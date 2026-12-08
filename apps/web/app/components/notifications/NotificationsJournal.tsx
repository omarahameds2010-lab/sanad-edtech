"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  ApiError,
  SERVICE_ERROR_MESSAGE,
  type NotificationRecord,
  type NotificationTypeValue,
} from "@/app/lib/api";
import { relativeTime } from "@/app/components/notifications/relative-time";
import {
  groupNotificationsByDay,
  mergeNotifications,
  NOTIFICATION_TYPES,
  typeMeta,
  unreadSummary,
} from "./lib/notifications";
import s from "./NotificationsJournal.module.css";

type LoadState = "loading" | "ready" | "error" | "forbidden";

const PAGE_SIZE = 20;

function errorMessage(cause: unknown): string {
  if (cause instanceof ApiError) {
    if (cause.status === 403) return "مالكش صلاحية تشوف الإشعارات دي.";
    if (cause.status >= 500 || cause.status === 0) return SERVICE_ERROR_MESSAGE;
    return cause.message;
  }
  return "تعذر تحميل الإشعارات.";
}

function stateOf(cause: unknown): LoadState {
  if (cause instanceof ApiError && cause.status === 403) return "forbidden";
  return "error";
}

function Letter({
  item,
  onOpen,
}: {
  item: NotificationRecord;
  onOpen: (item: NotificationRecord) => void;
}) {
  const meta = typeMeta(item.type);
  const content = (
    <>
      <span className={s.stamp} data-tone={meta.tone} aria-hidden>
        {meta.glyph}
      </span>
      <span className={s.letterBody}>
        <span className={s.letterTop}>
          <span className={s.letterTitle}>{item.title}</span>
          <time className={s.letterTime} dateTime={item.createdAt}>
            {relativeTime(item.createdAt)}
          </time>
        </span>
        {item.body ? <span className={s.letterText}>{item.body}</span> : null}
        <span className={s.letterFoot}>
          <span className={s.letterKind}>{meta.label}</span>
          {!item.readAt ? (
            <span className={s.unreadMark}>
              <span className={s.unreadDot} aria-hidden />
              غير مقروءة
            </span>
          ) : null}
          {item.href ? (
            <span className={s.letterAction} aria-hidden>
              افتح ←
            </span>
          ) : null}
        </span>
      </span>
    </>
  );

  return (
    <li className={s.letterItem} data-unread={!item.readAt}>
      {item.href ? (
        <Link
          href={item.href}
          className={s.letter}
          onClick={() => onOpen(item)}
        >
          {content}
        </Link>
      ) : (
        <button type="button" className={s.letter} onClick={() => onOpen(item)}>
          {content}
        </button>
      )}
    </li>
  );
}

function EmptyJourney({ filtered }: { filtered: boolean }) {
  return (
    <div className={s.empty}>
      <div className={s.emptyMark} aria-hidden>
        <span className={s.emptyLine} />
        <span className={s.emptyDot} data-active="true" />
        <span className={s.emptyDot} />
        <span className={s.emptyDot} />
      </div>
      <h2 className={s.emptyTitle}>
        {filtered ? "مفيش رسائل في الفلتر ده" : "الطريق هادي دلوقتي"}
      </h2>
      <p className={s.emptyBody}>
        {filtered
          ? "جرّب تشيل الفلتر أو ترجع لكل الرسائل."
          : "أول ما يتصحح واجب أو امتحان، أو تفتح محاضرة جديدة، هتلاقي الرسالة هنا. مفيش أي حاجة مستعجلة."}
      </p>
    </div>
  );
}

function Skeleton() {
  return (
    <div
      className={s.skeleton}
      aria-busy="true"
      aria-label="جاري تحميل الإشعارات"
    >
      {[0, 1, 2].map((index) => (
        <div className={s.skeletonRow} key={index}>
          <span className={s.skeletonStamp} />
          <span className={s.skeletonLines}>
            <span className={`${s.skeletonLine} ${s.skeletonLineWide}`} />
            <span className={`${s.skeletonLine} ${s.skeletonLineShort}`} />
          </span>
        </div>
      ))}
    </div>
  );
}

export function NotificationsJournal() {
  const { token } = useAuth();

  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<"" | NotificationTypeValue>("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [live, setLive] = useState("");
  const [offline, setOffline] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const filtersActive = typeFilter !== "" || unreadOnly;

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    setLoadState("loading");
    setError(null);
    api
      .listNotifications(token, {
        limit: PAGE_SIZE,
        type: typeFilter || undefined,
        read: unreadOnly ? "unread" : undefined,
      })
      .then((result) => {
        if (!alive) return;
        setItems(result.notifications);
        setUnreadCount(result.unreadCount);
        setNextCursor(result.nextCursor);
        setLoadState("ready");
      })
      .catch((cause) => {
        if (!alive) return;
        setItems([]);
        setError(errorMessage(cause));
        setLoadState(stateOf(cause));
      });
    return () => {
      alive = false;
    };
  }, [token, typeFilter, unreadOnly, retryTick]);

  async function markRead(item: NotificationRecord) {
    if (!token || item.readAt) return;
    const stamp = new Date().toISOString();
    setItems((current) =>
      current.map((row) =>
        row.id === item.id ? { ...row, readAt: stamp } : row,
      ),
    );
    setUnreadCount((count) => Math.max(0, count - 1));
    setLive("اتعلمت رسالة كمقروءة");
    try {
      await api.markNotificationRead(token, item.id);
    } catch {
      setItems((current) =>
        current.map((row) =>
          row.id === item.id ? { ...row, readAt: null } : row,
        ),
      );
      setUnreadCount((count) => count + 1);
      setLive("تعذر تعليم الرسالة كمقروءة");
    }
  }

  async function markAll() {
    if (!token || markingAll) return;
    const previousItems = items;
    const previousUnread = unreadCount;
    const stamp = new Date().toISOString();
    setMarkingAll(true);
    setItems((current) =>
      current.map((row) => (row.readAt ? row : { ...row, readAt: stamp })),
    );
    setUnreadCount(0);
    try {
      const result = await api.markAllNotificationsRead(token);
      setLive(`اتعلم ${result.updated} إشعار كمقروء`);
    } catch {
      setItems(previousItems);
      setUnreadCount(previousUnread);
      setLive("تعذر تعليم الكل كمقروء");
    } finally {
      setMarkingAll(false);
    }
  }

  async function loadMore() {
    if (!token || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await api.listNotifications(token, {
        limit: PAGE_SIZE,
        type: typeFilter || undefined,
        read: unreadOnly ? "unread" : undefined,
        cursor: nextCursor,
      });
      setItems((current) => mergeNotifications(current, result.notifications));
      setUnreadCount(result.unreadCount);
      setNextCursor(result.nextCursor);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoadingMore(false);
    }
  }

  if (!token) {
    return (
      <div className={s.page}>
        <div className={s.stateCard}>
          <h1 className={s.stateTitle}>سجّل الدخول أولًا</h1>
          <p className={s.stateBody}>
            عشان تشوف إشعاراتك، لازم تكون داخل بحسابك.
          </p>
          <Link className={s.stateAction} href="/login">
            تسجيل الدخول
          </Link>
        </div>
      </div>
    );
  }

  const groups = groupNotificationsByDay(items);

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>سند</p>
          <h1 className={s.title}>إشعاراتك</h1>
          <p className={s.summary}>{unreadSummary(unreadCount)}</p>
        </div>
        {unreadCount > 0 ? (
          <button
            type="button"
            className={s.markAll}
            onClick={() => void markAll()}
            disabled={markingAll}
          >
            {markingAll ? "بيتعلم…" : "علّم الكل كمقروء"}
          </button>
        ) : null}
      </header>

      <p className={s.srOnly} aria-live="polite">
        {live}
      </p>

      {offline ? (
        <p className={s.offline} role="status">
          أنت غير متصل. اللي ظاهر آخر نسخة معروفة، والتحديث هيستنى لما الاتصال
          يرجع.
        </p>
      ) : null}

      <div className={s.filters} role="group" aria-label="فلترة الإشعارات">
        <button
          type="button"
          className={`${s.filterChip} ${typeFilter === "" ? s.filterActive : ""}`}
          aria-pressed={typeFilter === ""}
          onClick={() => setTypeFilter("")}
        >
          الكل
        </button>
        {NOTIFICATION_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            className={`${s.filterChip} ${typeFilter === type ? s.filterActive : ""}`}
            aria-pressed={typeFilter === type}
            onClick={() => setTypeFilter(type)}
          >
            {typeMeta(type).short}
          </button>
        ))}
        <button
          type="button"
          className={`${s.filterChip} ${s.filterUnread} ${unreadOnly ? s.filterActive : ""}`}
          aria-pressed={unreadOnly}
          onClick={() => setUnreadOnly((value) => !value)}
        >
          غير المقروء فقط
        </button>
      </div>

      {loadState === "loading" ? <Skeleton /> : null}

      {loadState === "forbidden" ? (
        <div className={s.stateCard}>
          <h2 className={s.stateTitle}>مالكش صلاحية</h2>
          <p className={s.stateBody}>
            الوصول للإشعارات متاح لحسابك الشخصي فقط.
          </p>
        </div>
      ) : null}

      {loadState === "error" ? (
        <div className={s.stateCard}>
          <h2 className={s.stateTitle}>ما قدرناش نحمّل الرسائل</h2>
          <p className={s.stateBody}>{error ?? "حصل خطأ. جرّب تاني."}</p>
          <button
            type="button"
            className={s.stateAction}
            onClick={() => setRetryTick((value) => value + 1)}
          >
            حاول تاني
          </button>
        </div>
      ) : null}

      {loadState === "ready" && items.length === 0 ? (
        <EmptyJourney filtered={filtersActive} />
      ) : null}

      {loadState === "ready" && items.length > 0 ? (
        <div className={s.journal}>
          {groups.map((group) => (
            <section
              key={group.key}
              className={s.dayGroup}
              aria-labelledby={`day-${group.key}`}
            >
              <h2 className={s.dayHeading} id={`day-${group.key}`}>
                {group.label}
              </h2>
              <ol className={s.timeline}>
                {group.items.map((item) => (
                  <Letter
                    key={item.id}
                    item={item}
                    onOpen={(row) => void markRead(row)}
                  />
                ))}
              </ol>
            </section>
          ))}
        </div>
      ) : null}

      {loadState === "ready" && nextCursor ? (
        <button
          type="button"
          className={s.loadMore}
          onClick={() => void loadMore()}
          disabled={loadingMore}
        >
          {loadingMore ? "جاري التحميل…" : "رسائل أقدم"}
        </button>
      ) : null}

      <p className={s.footNote}>
        الرسائل دي بتتولد من أحداث حقيقية على المنصة: درجة واجب أو امتحان،
        شهادة، أو محاضرة جديدة. مفيش إشعارات تسويقية.
      </p>
    </div>
  );
}
