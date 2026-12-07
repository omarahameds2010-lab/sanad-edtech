"use client";

import Link from "next/link";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  ApiError,
  SERVICE_ERROR_MESSAGE,
  type FinanceOverview,
  type FinanceCourseBreakdown,
  type FinanceTransactionDetail,
  type FinanceTransactionRow,
  type FinanceTransactionsPage,
  type FinanceTrend,
  type TeacherCourse,
} from "@/app/lib/api";
import {
  AlertIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  InboxIcon,
  PaymentsIcon,
  ShieldAlertIcon,
} from "../components/TeacherIcons";
import {
  accountLabel,
  buildFilterUrl,
  currentPeriodKey,
  entrySideLabel,
  financeCsv,
  formatCount,
  formatFinanceDate,
  formatFinanceDateTime,
  formatMoneyMinor,
  groupRowsByDay,
  journeySegments,
  minorToDecimal,
  parseMoneyInput,
  parseSavedViews,
  paymentStatusLabel,
  periodLabel,
  providerLabel,
  SAVED_FINANCE_VIEWS_KEY,
  serializeSavedViews,
  shiftPeriodKey,
  shortPeriodLabel,
  signedMoney,
  toMinor,
  transactionKindLabel,
  type Numerals,
  type SavedFinanceView,
} from "./lib/finance";
import s from "./finance.module.css";

type LoadState = "loading" | "ready" | "error" | "forbidden";
type StateFilter = "all" | "received" | "refunded";
type DetailState = {
  id: string;
  state: "loading" | "ready" | "error";
  detail?: FinanceTransactionDetail;
  error?: string;
} | null;

const STATE_FILTERS: Array<{ value: StateFilter; label: string }> = [
  { value: "all", label: "الكل" },
  { value: "received", label: "محصّل" },
  { value: "refunded", label: "مرتجع" },
];

const TABLE_COLUMNS = 6;

/** Western digits by default; the teacher can switch to Arabic-Indic. */
const NumeralsContext = createContext<Numerals>("latn");

function useNumerals(): Numerals {
  return useContext(NumeralsContext);
}

function errorMessage(cause: unknown): string {
  if (cause instanceof ApiError) {
    if (cause.status === 403) return "مالكش صلاحية الوصول لبيانات المالية.";
    if (cause.status >= 500 || cause.status === 0) return SERVICE_ERROR_MESSAGE;
    return cause.message;
  }
  return "تعذر تحميل بيانات المالية.";
}

function stateOf(cause: unknown): LoadState {
  if (cause instanceof ApiError && cause.status === 403) return "forbidden";
  return "error";
}

/**
 * Roving focus for statement rows: ↑/↓ move between rows, Home/End jump to
 * the edges. Enter/Space still expand the focused row natively.
 */
function moveLedgerFocus(event: React.KeyboardEvent<HTMLButtonElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const toggles = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-ledger-toggle]"),
  );
  const index = toggles.indexOf(event.currentTarget);
  if (index < 0) return;
  event.preventDefault();
  const next =
    event.key === "Home"
      ? toggles[0]
      : event.key === "End"
        ? toggles[toggles.length - 1]
        : toggles[index + (event.key === "ArrowDown" ? 1 : -1)];
  next?.focus();
}

function downloadCsv(filename: string, content: string) {
  // BOM so Excel opens the Arabic CSV correctly.
  const blob = new Blob([`\uFEFF${content}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Hero figure that counts up once when it mounts (design §8).
 * Reduced motion and unsafe-range amounts render the final value directly.
 */
function CountUpMoney({ value }: { value: string }) {
  const target = toMinor(value);
  const numerals = useNumerals();
  const [shown, setShown] = useState<bigint>(target);

  useEffect(() => {
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (
      reduceMotion ||
      target <= toMinor("0") ||
      target > BigInt(Number.MAX_SAFE_INTEGER)
    ) {
      setShown(target);
      return;
    }
    let frame = 0;
    const started = performance.now();
    const duration = 600;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setShown(BigInt(Math.round(Number(target) * eased)));
      if (progress < 1) frame = requestAnimationFrame(tick);
      else setShown(target);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // `value` is the identity of the figure; re-renders with the same value
    // must not replay the animation.
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <span className={s.countUp}>
      <span className={s.srOnly}>
        {formatMoneyMinor(value, "EGP", numerals)}
      </span>
      <bdi aria-hidden>{formatMoneyMinor(shown, "EGP", numerals)}</bdi>
    </span>
  );
}

function Money({
  value,
  direction,
  className,
}: {
  value: string;
  direction?: "IN" | "OUT";
  className?: string;
}) {
  const numerals = useNumerals();
  if (!direction) {
    return (
      <bdi className={`${s.money} ${className ?? ""}`}>
        {formatMoneyMinor(value, "EGP", numerals)}
      </bdi>
    );
  }
  const { sign, glyph, amount } = signedMoney(value, direction, numerals);
  return (
    <span className={`${s.money} ${className ?? ""}`}>
      <span className={s.srOnly}>
        {direction === "OUT" ? "مبلغ خارج" : "مبلغ داخل"}
      </span>
      <span className={s.amountGlyph} aria-hidden>
        {glyph}
      </span>
      <bdi>
        {sign} {amount}
      </bdi>
    </span>
  );
}

function TrendStrip({
  trend,
  activePeriod,
  onSelect,
  bare = false,
}: {
  trend: FinanceTrend | null;
  activePeriod: string;
  onSelect: (key: string) => void;
  bare?: boolean;
}) {
  const numerals = useNumerals();
  if (!trend) return null;
  const hasActivity = trend.months.some(
    (month) =>
      toMinor(month.collectedMinor) > toMinor("0") ||
      toMinor(month.refundedMinor) > toMinor("0"),
  );
  if (!hasActivity) return null;

  const max = Math.max(
    1,
    ...trend.months.map((month) =>
      Math.max(
        Number(toMinor(month.collectedMinor)),
        Number(toMinor(month.refundedMinor)),
      ),
    ),
  );

  return (
    <section
      className={bare ? s.analysisSection : `${s.panel} ${s.trendPanel}`}
      aria-labelledby={bare ? undefined : "finance-trend-title"}
    >
      {bare ? null : (
        <div className={s.trendHead}>
          <h2 className={s.panelTitle} id="finance-trend-title">
            آخر ٦ شهور
          </h2>
          <p className={s.panelBody}>
            كل شهر من الدفتر. اضغط على شهر تفتح حركاته.
          </p>
        </div>
      )}
      <div className={s.trendBars}>
        {trend.months.map((month) => {
          const collected = Number(toMinor(month.collectedMinor));
          const refunded = Number(toMinor(month.refundedMinor));
          const active = month.key === activePeriod;
          return (
            <button
              key={month.key}
              type="button"
              className={`${s.trendMonth} ${active ? s.trendMonthActive : ""}`}
              onClick={() => onSelect(month.key)}
              aria-pressed={active}
              title={`${periodLabel(month.key, numerals)} · محصّل ${formatMoneyMinor(month.collectedMinor, "EGP", numerals)} · مرتجع ${formatMoneyMinor(month.refundedMinor, "EGP", numerals)}`}
              aria-label={`${periodLabel(month.key, numerals)}: محصّل ${formatMoneyMinor(month.collectedMinor, "EGP", numerals)}، مرتجع ${formatMoneyMinor(month.refundedMinor, "EGP", numerals)}`}
            >
              <span className={s.trendBarTrack} aria-hidden>
                <span
                  className={s.trendBarCollected}
                  style={{
                    height:
                      collected > 0
                        ? `${Math.max(3, Math.round((collected / max) * 100))}%`
                        : "0%",
                  }}
                />
                {refunded > 0 ? (
                  <span
                    className={s.trendBarRefunded}
                    style={{
                      height: `${Math.max(2, Math.round((Math.min(refunded, collected) / max) * 100))}%`,
                    }}
                  />
                ) : null}
              </span>
              <span className={s.trendMonthLabel}>
                {shortPeriodLabel(month.key, numerals)}
              </span>
            </button>
          );
        })}
      </div>
      <p className={s.trendLegend}>
        <span className={`${s.legendSwatch} ${s.legendNet}`} aria-hidden />
        محصّل
        <span className={`${s.legendSwatch} ${s.legendRefunded}`} aria-hidden />
        مرتجع
      </p>

      <details className={s.dataTable}>
        <summary className={s.dataTableSummary}>عرض كجدول</summary>
        <div className={s.dataTableWrap}>
          <table className={s.dataTableGrid}>
            <caption className={s.srOnly}>حركة آخر ٦ شهور لكل شهر</caption>
            <thead>
              <tr>
                <th scope="col">الشهر</th>
                <th scope="col">محصّل</th>
                <th scope="col">مرتجع</th>
                <th scope="col">صافي</th>
              </tr>
            </thead>
            <tbody>
              {trend.months.map((month) => (
                <tr key={month.key}>
                  <th scope="row">{periodLabel(month.key, numerals)}</th>
                  <td>
                    <bdi>
                      {formatMoneyMinor(month.collectedMinor, "EGP", numerals)}
                    </bdi>
                  </td>
                  <td>
                    <bdi>
                      {formatMoneyMinor(month.refundedMinor, "EGP", numerals)}
                    </bdi>
                  </td>
                  <td>
                    <bdi>
                      {formatMoneyMinor(month.netMinor, "EGP", numerals)}
                    </bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function BreakdownPanel({
  breakdown,
  onSelectCourse,
  bare = false,
}: {
  breakdown: FinanceCourseBreakdown | null;
  onSelectCourse: (courseId: string) => void;
  bare?: boolean;
}) {
  const numerals = useNumerals();
  if (!breakdown || breakdown.rows.length === 0) return null;
  const max = Math.max(
    1,
    ...breakdown.rows.map((row) => Math.abs(Number(toMinor(row.netMinor)))),
  );
  const hasUnattributed =
    toMinor(breakdown.unattributed.collectedMinor) > toMinor("0") ||
    toMinor(breakdown.unattributed.refundedMinor) > toMinor("0");

  return (
    <section
      className={bare ? s.analysisSection : `${s.panel} ${s.breakdownPanel}`}
      aria-labelledby={bare ? undefined : "finance-breakdown-title"}
    >
      {bare ? null : (
        <div className={s.trendHead}>
          <h2 className={s.panelTitle} id="finance-breakdown-title">
            الفلوس جت منين؟
          </h2>
          <p className={s.panelBody}>
            توزيع حركات الشهر على الكورسات. اضغط على كورس تفلتر الكشف عليه.
          </p>
        </div>
      )}

      <ul className={s.breakdownList}>
        {breakdown.rows.map((row) => {
          const net = toMinor(row.netMinor);
          const negative = net < toMinor("0");
          const width = Math.max(
            2,
            Math.round((Math.abs(Number(net)) / max) * 100),
          );
          return (
            <li key={row.courseId ?? row.courseName}>
              <button
                type="button"
                className={s.breakdownRow}
                onClick={() => row.courseId && onSelectCourse(row.courseId)}
                disabled={!row.courseId}
                aria-label={`${row.courseName}: صافي ${formatMoneyMinor(row.netMinor, "EGP", numerals)}، اعرض حركاته`}
              >
                <span className={s.breakdownName}>{row.courseName}</span>
                <span className={s.breakdownTrack} aria-hidden>
                  <span
                    className={`${s.breakdownBar} ${
                      negative ? s.breakdownBarNegative : ""
                    }`}
                    style={{ inlineSize: `${width}%` }}
                  />
                </span>
                <bdi
                  className={`${s.breakdownAmount} ${
                    negative ? s.breakdownAmountNegative : ""
                  }`}
                >
                  {net > toMinor("0") ? "+" : ""}
                  {formatMoneyMinor(row.netMinor, "EGP", numerals)}
                </bdi>
                <span className={s.breakdownMeta}>
                  محصّل {formatMoneyMinor(row.collectedMinor, "EGP", numerals)}{" "}
                  · مرتجع {formatMoneyMinor(row.refundedMinor, "EGP", numerals)}
                </span>
              </button>
            </li>
          );
        })}

        {hasUnattributed ? (
          <li>
            <div className={`${s.breakdownRow} ${s.breakdownStatic}`}>
              <span className={s.breakdownName}>بدون كورس مرتبط</span>
              <span className={s.breakdownTrack} aria-hidden>
                <span className={s.breakdownBarGhost} />
              </span>
              <bdi className={s.breakdownAmount}>
                {formatMoneyMinor(
                  breakdown.unattributed.collectedMinor,
                  "EGP",
                  numerals,
                )}
              </bdi>
              <span className={s.breakdownMeta}>
                محصّل{" "}
                {formatMoneyMinor(
                  breakdown.unattributed.collectedMinor,
                  "EGP",
                  numerals,
                )}{" "}
                · مرتجع{" "}
                {formatMoneyMinor(
                  breakdown.unattributed.refundedMinor,
                  "EGP",
                  numerals,
                )}
              </span>
            </div>
          </li>
        ) : null}
      </ul>

      <p className={s.legendMuted}>
        التوزيع نسبةً لإجمالي بنود الطلب، ومجموع الأجزاء دايمًا بيرجع لنفس مبلغ
        القيد. ده توزيع للحركات الحقيقية مش رقم جديد.
        {breakdown.truncated
          ? " الشهر فيه حركات أكتر من سقف الفحص، فالتوزيع ناقص."
          : ""}
      </p>

      <details className={s.dataTable}>
        <summary className={s.dataTableSummary}>عرض كجدول</summary>
        <div className={s.dataTableWrap}>
          <table className={s.dataTableGrid}>
            <caption className={s.srOnly}>
              توزيع حركات الشهر على الكورسات
            </caption>
            <thead>
              <tr>
                <th scope="col">الكورس</th>
                <th scope="col">محصّل</th>
                <th scope="col">مرتجع</th>
                <th scope="col">صافي</th>
              </tr>
            </thead>
            <tbody>
              {breakdown.rows.map((row) => (
                <tr key={row.courseId ?? row.courseName}>
                  <th scope="row">{row.courseName}</th>
                  <td>
                    <bdi>
                      {formatMoneyMinor(row.collectedMinor, "EGP", numerals)}
                    </bdi>
                  </td>
                  <td>
                    <bdi>
                      {formatMoneyMinor(row.refundedMinor, "EGP", numerals)}
                    </bdi>
                  </td>
                  <td>
                    <bdi>{formatMoneyMinor(row.netMinor, "EGP", numerals)}</bdi>
                  </td>
                </tr>
              ))}
              {hasUnattributed ? (
                <tr>
                  <th scope="row">بدون كورس مرتبط</th>
                  <td>
                    <bdi>
                      {formatMoneyMinor(
                        breakdown.unattributed.collectedMinor,
                        "EGP",
                        numerals,
                      )}
                    </bdi>
                  </td>
                  <td>
                    <bdi>
                      {formatMoneyMinor(
                        breakdown.unattributed.refundedMinor,
                        "EGP",
                        numerals,
                      )}
                    </bdi>
                  </td>
                  <td>—</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function AnalysisPanel({
  trend,
  breakdown,
  activePeriod,
  onSelectPeriod,
  onSelectCourse,
}: {
  trend: FinanceTrend | null;
  breakdown: FinanceCourseBreakdown | null;
  activePeriod: string;
  onSelectPeriod: (key: string) => void;
  onSelectCourse: (courseId: string) => void;
}) {
  const [tab, setTab] = useState<"months" | "courses">("months");
  const hasTrend = Boolean(
    trend &&
    trend.months.some(
      (month) =>
        toMinor(month.collectedMinor) > toMinor("0") ||
        toMinor(month.refundedMinor) > toMinor("0"),
    ),
  );
  const hasBreakdown = Boolean(breakdown && breakdown.rows.length > 0);
  if (!hasTrend && !hasBreakdown) return null;

  const effective: "months" | "courses" = !hasTrend
    ? "courses"
    : !hasBreakdown
      ? "months"
      : tab;

  return (
    <section
      className={`${s.panel} ${s.analysisPanel}`}
      aria-labelledby="finance-analysis-title"
    >
      <div className={s.analysisHead}>
        <div>
          <h2 className={s.panelTitle} id="finance-analysis-title">
            تحليل الشهر
          </h2>
          <p className={s.panelBody}>
            {effective === "months"
              ? "كل شهر من الدفتر. اضغط على شهر تفتح حركاته."
              : "توزيع حركات الشهر على الكورسات. اضغط على كورس تفلتر الكشف عليه."}
          </p>
        </div>
        {hasTrend && hasBreakdown ? (
          <div className={s.tabGroup} role="group" aria-label="عرض التحليل">
            <button
              type="button"
              className={`${s.tab} ${effective === "months" ? s.tabActive : ""}`}
              aria-pressed={effective === "months"}
              onClick={() => setTab("months")}
            >
              الشهور
            </button>
            <button
              type="button"
              className={`${s.tab} ${effective === "courses" ? s.tabActive : ""}`}
              aria-pressed={effective === "courses"}
              onClick={() => setTab("courses")}
            >
              الكورسات
            </button>
          </div>
        ) : null}
      </div>

      {hasTrend ? (
        <div hidden={effective !== "months"}>
          <TrendStrip
            trend={trend}
            activePeriod={activePeriod}
            onSelect={onSelectPeriod}
            bare
          />
        </div>
      ) : null}
      {hasBreakdown ? (
        <div hidden={effective !== "courses"}>
          <BreakdownPanel
            breakdown={breakdown}
            onSelectCourse={onSelectCourse}
            bare
          />
        </div>
      ) : null}
    </section>
  );
}

function JourneyBar({
  overview,
  onFilter,
}: {
  overview: FinanceOverview;
  onFilter: (state: StateFilter) => void;
}) {
  const numerals = useNumerals();
  const segments = journeySegments(
    overview.totals.collectedMinor,
    overview.totals.refundedMinor,
  );
  const hasTiny = segments.some((segment) => segment.tiny);
  const refundsExceed =
    toMinor(overview.totals.refundedMinor) >
    toMinor(overview.totals.collectedMinor);
  const netMinor = overview.totals.netAfterRefundsMinor;
  const refundedMinor = overview.totals.refundedMinor;

  return (
    <div className={s.journey}>
      <div
        className={s.journeyBar}
        role="img"
        aria-label={`من إجمالي المحصّل: صافي لك ${formatMoneyMinor(netMinor, "EGP", numerals)} ومرتجع ${formatMoneyMinor(refundedMinor, "EGP", numerals)}`}
      >
        {segments.map((segment) => (
          <span
            key={segment.key}
            className={`${s.journeySegment} ${
              segment.key === "net" ? s.journeyNet : s.journeyRefunded
            } ${segment.tiny ? s.journeyTiny : ""}`}
            style={{ flexBasis: `${segment.percent}%` }}
          />
        ))}
      </div>
      <div className={s.journeyLegend}>
        <button
          type="button"
          className={s.legendItem}
          onClick={() => onFilter("received")}
          aria-label={`اعرض حركات التحصيل، صافي لك ${formatMoneyMinor(netMinor, "EGP", numerals)}`}
        >
          <span className={`${s.legendSwatch} ${s.legendNet}`} aria-hidden />
          <span>صافي لك</span>
          <bdi className={s.legendAmount}>
            {formatMoneyMinor(netMinor, "EGP", numerals)}
          </bdi>
          <span className={s.legendArrow} aria-hidden>
            ←
          </span>
        </button>
        <button
          type="button"
          className={s.legendItem}
          onClick={() => onFilter("refunded")}
          aria-label={`اعرض المرتجعات، ${formatMoneyMinor(refundedMinor, "EGP", numerals)}`}
        >
          <span
            className={`${s.legendSwatch} ${s.legendRefunded}`}
            aria-hidden
          />
          <span>مرتجع</span>
          <bdi className={s.legendAmount}>
            {formatMoneyMinor(refundedMinor, "EGP", numerals)}
          </bdi>
          <span className={s.legendArrow} aria-hidden>
            ←
          </span>
        </button>
      </div>
      {hasTiny ? (
        <p className={s.legendMuted}>
          في جزء صغير مكبّر للظهور؛ النسب الحقيقية مكتوبة في المبالغ.
        </p>
      ) : null}
      {refundsExceed ? (
        <p className={s.legendMuted}>
          المرتجعات في الفترة دي أكتر من المحصّل، فالشريط كلّه بلون المرتجع.
        </p>
      ) : null}
    </div>
  );
}

function OverviewPanel({
  overview,
  trend,
  breakdown,
  activePeriod,
  onSelectPeriod,
  onExportCsv,
  exporting,
  exportDone,
  exportNotice,
  onShowLedger,
  onShowCourse,
}: {
  overview: FinanceOverview;
  trend: FinanceTrend | null;
  breakdown: FinanceCourseBreakdown | null;
  activePeriod: string;
  onSelectPeriod: (key: string) => void;
  onExportCsv: () => void;
  exporting: boolean;
  exportDone: boolean;
  exportNotice: string | null;
  onShowLedger: (state: StateFilter) => void;
  onShowCourse: (courseId: string) => void;
}) {
  const numerals = useNumerals();
  const negativeNet =
    toMinor(overview.totals.netAfterRefundsMinor) < toMinor("0");
  return (
    <>
      <section
        key={overview.period.key}
        className={s.hero}
        aria-labelledby="finance-hero-label"
      >
        <div className={s.heroTop}>
          <div>
            <p className={s.heroLabel} id="finance-hero-label">
              صافي التحصيل بعد المرتجعات
            </p>
            <p className={s.heroFigure}>
              <CountUpMoney value={overview.totals.netAfterRefundsMinor} />
            </p>
            <p className={s.heroDefinition}>
              إجمالي اللي اتحصّل من الطلاب ناقص اللي اترجع لهم، قبل خصم عمولة
              المنصة. الرقم من دفتر حسابات المنصة، مش من عدّاد منفصل.
            </p>
            {negativeNet ? (
              <p className={s.heroWarning}>
                <AlertIcon size={14} />
                المرتجعات في الشهر ده أكتر من المحصّل، فالصافي سالب. الرقم ظاهر
                زي ما هو مش مخفي.
              </p>
            ) : null}

            <div className={s.equation}>
              <button
                type="button"
                className={s.equationItem}
                onClick={() => onShowLedger("received")}
                aria-label="اعرض حركات التحصيل"
              >
                <span className={s.equationLabel}>محصّل</span>
                <bdi className={`${s.equationValue} ${s.equationIn}`}>
                  {formatMoneyMinor(
                    overview.totals.collectedMinor,
                    "EGP",
                    numerals,
                  )}
                </bdi>
              </button>
              <span className={s.equationOp}>
                <span aria-hidden>−</span>
                <span className={s.srOnly}>ناقص</span>
              </span>
              <button
                type="button"
                className={s.equationItem}
                onClick={() => onShowLedger("refunded")}
                aria-label="اعرض حركات المرتجع"
              >
                <span className={s.equationLabel}>مرتجع</span>
                <bdi className={`${s.equationValue} ${s.equationOut}`}>
                  {formatMoneyMinor(
                    overview.totals.refundedMinor,
                    "EGP",
                    numerals,
                  )}
                </bdi>
              </button>
              <span className={s.equationOp}>
                <span aria-hidden>=</span>
                <span className={s.srOnly}>يساوي</span>
              </span>
              <button
                type="button"
                className={`${s.equationItem} ${s.equationTotal}`}
                onClick={() => onShowLedger("all")}
                aria-label="اعرض كل الحركات اللي كوّنت الرقم"
              >
                <span className={s.equationLabel}>صافي</span>
                <bdi className={s.equationValue}>
                  {formatMoneyMinor(
                    overview.totals.netAfterRefundsMinor,
                    "EGP",
                    numerals,
                  )}
                </bdi>
              </button>
            </div>
          </div>
          <div className={s.asOf}>
            <span className={s.asOfLive}>
              <span className={s.liveDot} aria-hidden />
              آخر تحديث {formatFinanceDateTime(overview.asOf, numerals)}
            </span>
            {overview.pendingGatewayConfirmation > 0 ? (
              <>
                <br />
                {formatCount(
                  overview.pendingGatewayConfirmation,
                  numerals,
                )}{" "}
                دفعة بانتظار تأكيد بوابة الدفع
              </>
            ) : null}
          </div>
        </div>

        <JourneyBar overview={overview} onFilter={onShowLedger} />

        <p className={s.untrackedNote}>
          لسه مش متتبع: قيد الانتظار، متاح، عمولة المنصة، والتحويلات.
        </p>
      </section>

      <div className={s.statStrip}>
        <button
          type="button"
          className={s.stat}
          onClick={() => onShowLedger("received")}
        >
          <span className={s.statLabel}>محصّل</span>
          <span className={`${s.statValue} ${s.statValueIn}`}>
            <Money value={overview.totals.collectedMinor} />
          </span>
          <span className={s.statHint}>
            {formatCount(overview.totals.captureCount, numerals)} حركة · اعرض
          </span>
        </button>
        <button
          type="button"
          className={s.stat}
          onClick={() => onShowLedger("refunded")}
        >
          <span className={s.statLabel}>مرتجع</span>
          <span className={`${s.statValue} ${s.statValueOut}`}>
            <Money value={overview.totals.refundedMinor} />
          </span>
          <span className={s.statHint}>
            {formatCount(overview.totals.refundCount, numerals)} استرداد · اعرض
          </span>
        </button>
        <div className={s.stat}>
          <span className={s.statLabel}>طلاب دافعين</span>
          <span className={s.statValue}>
            {formatCount(overview.payingStudents, numerals)}
          </span>
          <span className={s.statHint}>بيتحسب الطالب مرة واحدة</span>
        </div>
      </div>

      <AnalysisPanel
        trend={trend}
        breakdown={breakdown}
        activePeriod={activePeriod}
        onSelectPeriod={onSelectPeriod}
        onSelectCourse={onShowCourse}
      />

      <div className={s.toolsStrip}>
        <span className={s.toolsPayout}>
          <ClockIcon size={14} />
          التحويل القادم: مش متاح لسه
        </span>
        <div className={s.toolsActions}>
          <button
            type="button"
            className={`${s.exportButton} ${s.exportButtonActive} ${
              exportDone ? s.exportButtonDone : ""
            }`}
            onClick={onExportCsv}
            disabled={exporting}
            aria-describedby="finance-export-note"
          >
            {exportDone ? (
              <>
                <CheckIcon size={14} /> تم التنزيل
              </>
            ) : exporting ? (
              "جاري التجهيز…"
            ) : (
              "CSV"
            )}
          </button>
          <button
            type="button"
            className={`${s.exportButton} ${s.exportButtonActive}`}
            onClick={() => window.print()}
          >
            طباعة / PDF
          </button>
          <span className={s.toolsNote} id="finance-export-note">
            CSV لكل سطور الفلتر الحالي. PDF وExcel لسه مش متاحين.
          </span>
        </div>
        {exportNotice ? (
          <p className={s.exportNotice} role="status">
            {exportNotice}
          </p>
        ) : null}
      </div>
    </>
  );
}

function StateCard({
  icon,
  title,
  body,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={s.stateCard}>
      <span className={s.stateIcon} aria-hidden>
        {icon}
      </span>
      <h2 className={s.stateTitle}>{title}</h2>
      <p className={s.stateBody}>{body}</p>
      {action}
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className={s.skeleton} aria-busy="true" aria-label="جاري تحميل الملخص">
      <div className={s.skeletonHero}>
        <span className={`${s.skeletonLine} ${s.skeletonLineSm}`} />
        <span className={`${s.skeletonLine} ${s.skeletonLineHero}`} />
        <span className={`${s.skeletonLine} ${s.skeletonLineMd}`} />
        <span className={`${s.skeletonLine} ${s.skeletonLineBar}`} />
      </div>
      <div className={s.skeletonKpis}>
        {[0, 1, 2, 3].map((index) => (
          <span className={s.skeletonKpi} key={index} />
        ))}
      </div>
    </div>
  );
}

function LedgerSkeleton() {
  return (
    <div
      className={s.skeleton}
      aria-busy="true"
      aria-label="جاري تحميل الحركات"
    >
      {[0, 1, 2, 3].map((index) => (
        <div className={s.skeletonRow} key={index}>
          <span className={`${s.skeletonLine} ${s.skeletonLineSm}`} />
          <span className={`${s.skeletonLine} ${s.skeletonLineMd}`} />
          <span className={`${s.skeletonLine} ${s.skeletonLineAmount}`} />
        </div>
      ))}
    </div>
  );
}

function CopyValue({ value, ltr }: { value: string; ltr?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className={s.copyRow}>
      <span className={`${s.detailValue} ${ltr ? s.detailValueLtr : ""}`}>
        {value}
      </span>
      <button
        type="button"
        className={s.copyButton}
        aria-label={`نسخ ${value}`}
        onClick={() => {
          const clipboard = navigator.clipboard;
          if (!clipboard) return;
          clipboard
            .writeText(value)
            .then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1600);
            })
            .catch(() => {
              /* clipboard denied: the value stays selectable */
            });
        }}
      >
        {copied ? (
          <CheckIcon size={13} />
        ) : (
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V5a2 2 0 0 1 2-2h10" />
          </svg>
        )}
        <span className={s.copyLabel}>{copied ? "تم النسخ" : "نسخ"}</span>
      </button>
    </span>
  );
}

function EmptyJourney() {
  const states = [
    { label: "قيد الانتظار", hint: "بعد الدفع", dot: s.dotPending },
    { label: "متاح", hint: "بعد الاسترداد", dot: s.dotAvailable },
    { label: "عمولة المنصة", hint: "نصيب المنصة", dot: s.dotCommission },
    { label: "مرتجع", hint: "رجعت لطالب", dot: s.dotRefunded },
    { label: "تم التحويل", hint: "وصلت لك", dot: s.dotPaid },
  ];
  return (
    <div className={s.emptyJourney}>
      <ol className={s.journeyPath} aria-label="رحلة الفلوس">
        {states.map((state) => (
          <li className={s.journeyStep} key={state.label}>
            <span className={s.journeyStepMark}>
              <span className={`${s.journeyDot} ${state.dot}`} aria-hidden />
            </span>
            <span className={s.journeyStepLabel}>{state.label}</span>
            <span className={s.journeyStepHint}>{state.hint}</span>
          </li>
        ))}
      </ol>
      <p className={s.stateBody}>
        أول عملية دفع هتظهر هنا. دلوقتي بنسجل المحصّل والمرتجع فقط؛ قيد الانتظار
        والمتاح والعمولة والتحويلات لسه مش متتبعة.
      </p>
    </div>
  );
}

function RowDetails({
  row,
  detail,
  onRetry,
}: {
  row: FinanceTransactionRow;
  detail: DetailState;
  onRetry?: () => void;
}) {
  const numerals = useNumerals();
  const current = detail && detail.id === row.id ? detail : null;
  const ready = current?.state === "ready" ? current.detail : undefined;
  const details: Array<{
    label: string;
    value: string | null;
    ltr?: boolean;
    copy?: boolean;
  }> = [
    { label: "نوع الحركة", value: transactionKindLabel(row.kind) },
    { label: "رقم الطلب", value: row.orderNumber, ltr: true, copy: true },
    { label: "بوابة الدفع", value: providerLabel(row.provider) },
    {
      label: "مرجع البوابة",
      value: row.providerTransactionId,
      ltr: true,
      copy: true,
    },
    { label: "حالة الدفعة", value: paymentStatusLabel(row.paymentStatus) },
    { label: "سبب الاسترداد", value: row.refundReason },
  ].filter((entry) => Boolean(entry.value));

  return (
    <>
      <div className={s.detailGrid}>
        {details.map((entry) => (
          <div className={s.detailItem} key={entry.label}>
            <span className={s.detailLabel}>{entry.label}</span>
            {entry.copy && entry.value ? (
              <CopyValue value={entry.value} ltr={entry.ltr} />
            ) : (
              <span
                className={`${s.detailValue} ${entry.ltr ? s.detailValueLtr : ""}`}
              >
                {entry.value}
              </span>
            )}
          </div>
        ))}
      </div>

      {current?.state === "loading" ? (
        <p className={s.detailNote}>جاري جلب القيد من الدفتر…</p>
      ) : null}
      {current?.state === "error" ? (
        <p className={s.detailNote}>
          {current.error}{" "}
          {onRetry ? (
            <button type="button" className={s.inlineRetry} onClick={onRetry}>
              حاول تاني
            </button>
          ) : null}
        </p>
      ) : null}

      {ready ? (
        <div className={s.derivation}>
          <p className={s.derivationTitle}>القيد المحاسبي ورا الرقم ده</p>
          {ready.entries.length > 0 ? (
            <ul className={s.derivationList}>
              {ready.entries.map((line) => (
                <li key={line.id} className={s.derivationLine}>
                  <span className={s.derivationAccount}>
                    {accountLabel(line.accountCode)}
                  </span>
                  <span className={s.derivationSide}>
                    {entrySideLabel(line.entryType)}
                  </span>
                  <bdi className={s.derivationAmount}>
                    {formatMoneyMinor(line.amountMinor, "EGP", numerals)}
                  </bdi>
                </li>
              ))}
            </ul>
          ) : (
            <p className={s.detailNote}>مفيش سطور مرتبطة بالقيد ده.</p>
          )}
          <p className={s.detailNote}>
            دفتر القيد المزدوج: مجموع المدين = مجموع الدائن. العمولة لسه مش
            مسجلة في الدفتر، فأي رقم ليها مش موجود هنا.
          </p>
          {ready.refund ? (
            <p className={s.detailNote}>
              حالة الاسترداد: {ready.refund.status}
              {ready.refund.reason ? ` · السبب: ${ready.refund.reason}` : ""}
            </p>
          ) : null}
        </div>
      ) : null}

      <p className={s.detailNote}>
        السطر ده من دفتر الحسابات (حساب التسوية)؛ مفيش تعديل يدوي على الحركات،
        وأي تصحيح بيتسجل كحركة جديدة.
      </p>
    </>
  );
}

export default function TeacherFinancePage() {
  const { token, userName } = useAuth();

  const [period, setPeriod] = useState(() => currentPeriodKey());
  const [overview, setOverview] = useState<FinanceOverview | null>(null);
  const [overviewState, setOverviewState] = useState<LoadState>("loading");
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [ledger, setLedger] = useState<FinanceTransactionsPage | null>(null);
  const [ledgerState, setLedgerState] = useState<LoadState>("loading");
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const [stateFilter, setStateFilter] = useState<StateFilter>("all");
  const [courseId, setCourseId] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [minInput, setMinInput] = useState("");
  const [maxInput, setMaxInput] = useState("");
  const [minMinor, setMinMinor] = useState("");
  const [maxMinor, setMaxMinor] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [savedViews, setSavedViews] = useState<SavedFinanceView[]>([]);
  const [viewName, setViewName] = useState("");
  const [numerals, setNumerals] = useState<Numerals>("latn");
  const [courses, setCourses] = useState<TeacherCourse[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<DetailState>(null);
  const [detailRetryTick, setDetailRetryTick] = useState(0);
  const [trend, setTrend] = useState<FinanceTrend | null>(null);
  const [breakdown, setBreakdown] = useState<FinanceCourseBreakdown | null>(
    null,
  );
  const [density, setDensity] = useState<"comfortable" | "compact">(
    "comfortable",
  );
  const [exporting, setExporting] = useState(false);
  const [exportDone, setExportDone] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [offline, setOffline] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const ledgerRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const periodToday = useMemo(() => currentPeriodKey(), []);
  const filtersActive =
    stateFilter !== "all" ||
    courseId !== "" ||
    search !== "" ||
    minMinor !== "" ||
    maxMinor !== "";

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

  // Shared filter links: ?period=2026-12&state=received&course=<id>&q=ORD
  // is read once on mount. The URL is not rewritten afterwards.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedPeriod = params.get("period");
    if (requestedPeriod && /^\d{4}-\d{2}$/.test(requestedPeriod)) {
      setPeriod(requestedPeriod);
    }
    const requestedState = params.get("state");
    if (
      requestedState === "all" ||
      requestedState === "received" ||
      requestedState === "refunded"
    ) {
      setStateFilter(requestedState);
    }
    const requestedCourse = params.get("course");
    if (requestedCourse) setCourseId(requestedCourse);
    const requestedQuery = params.get("q");
    if (requestedQuery) {
      setSearch(requestedQuery);
      setSearchInput(requestedQuery);
    }
    const requestedMin = params.get("min");
    if (requestedMin && /^\d+$/.test(requestedMin)) {
      setMinMinor(requestedMin);
      setMinInput(minorToDecimal(requestedMin));
    }
    const requestedMax = params.get("max");
    if (requestedMax && /^\d+$/.test(requestedMax)) {
      setMaxMinor(requestedMax);
      setMaxInput(minorToDecimal(requestedMax));
    }
  }, []);

  // Display preferences and saved views are per device.
  useEffect(() => {
    const storedNumerals = window.localStorage.getItem(
      "sanad:finance:numerals",
    );
    if (storedNumerals === "arab" || storedNumerals === "latn") {
      setNumerals(storedNumerals);
    }
    setSavedViews(
      parseSavedViews(window.localStorage.getItem(SAVED_FINANCE_VIEWS_KEY)),
    );
  }, []);

  function toggleNumerals() {
    setNumerals((previous) => {
      const next = previous === "latn" ? "arab" : "latn";
      window.localStorage.setItem("sanad:finance:numerals", next);
      return next;
    });
  }

  function persistViews(next: SavedFinanceView[]) {
    setSavedViews(next);
    window.localStorage.setItem(
      SAVED_FINANCE_VIEWS_KEY,
      serializeSavedViews(next),
    );
  }

  function saveCurrentView() {
    const name = viewName.trim();
    if (!name) return;
    const view: SavedFinanceView = {
      id: `v-${Date.now().toString(36)}`,
      name: name.slice(0, 40),
      period,
      state: stateFilter,
      courseId,
      q: search,
      minMinor,
      maxMinor,
    };
    persistViews([view, ...savedViews.filter((entry) => entry.name !== name)]);
    setViewName("");
  }

  function applyView(view: SavedFinanceView) {
    setPeriod(view.period || currentPeriodKey());
    setStateFilter(view.state);
    setCourseId(view.courseId);
    setSearch(view.q);
    setSearchInput(view.q);
    setMinMinor(view.minMinor);
    setMaxMinor(view.maxMinor);
    setMinInput(view.minMinor ? minorToDecimal(view.minMinor) : "");
    setMaxInput(view.maxMinor ? minorToDecimal(view.maxMinor) : "");
    setAmountError(null);
  }

  function removeView(id: string) {
    persistViews(savedViews.filter((view) => view.id !== id));
  }

  function applyAmountRange(event: React.FormEvent) {
    event.preventDefault();
    const parsedMin = minInput.trim() ? parseMoneyInput(minInput) : "";
    const parsedMax = maxInput.trim() ? parseMoneyInput(maxInput) : "";
    if (parsedMin === null || parsedMax === null) {
      setAmountError(
        "اكتب المبلغ بالجنيه، بحد أقصى قرشين عشريين. مثال: 250.50",
      );
      return;
    }
    const minValue = parsedMin ?? "";
    const maxValue = parsedMax ?? "";
    if (minValue && maxValue && BigInt(minValue) > BigInt(maxValue)) {
      setAmountError("«من» أكبر من «إلى».");
      return;
    }
    setAmountError(null);
    setMinMinor(minValue);
    setMaxMinor(maxValue);
  }

  // "/" focuses the statement search from anywhere on the page, Esc clears it.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;
      if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === "Escape" && target === searchRef.current) {
        setSearchInput("");
        setSearch("");
        searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Coming back to the tab after a while refreshes the statement.
  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt && Date.now() - hiddenAt > 60_000) {
        setRetryTick((value) => value + 1);
      }
      hiddenAt = 0;
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    setOverviewState("loading");
    setOverviewError(null);
    api
      .getFinanceOverview(token, period)
      .then((result) => {
        if (!alive) return;
        setOverview(result);
        setOverviewState("ready");
      })
      .catch((cause) => {
        if (!alive) return;
        setOverviewError(errorMessage(cause));
        setOverviewState(stateOf(cause));
      });
    return () => {
      alive = false;
    };
  }, [token, period, retryTick]);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    setLedgerState("loading");
    setLedgerError(null);
    setExpandedId(null);
    api
      .getFinanceTransactions(token, {
        period,
        state: stateFilter,
        courseId: courseId || undefined,
        q: search || undefined,
        minMinor: minMinor || undefined,
        maxMinor: maxMinor || undefined,
      })
      .then((result) => {
        if (!alive) return;
        setLedger(result);
        setLedgerState("ready");
      })
      .catch((cause) => {
        if (!alive) return;
        setLedger(null);
        setLedgerError(errorMessage(cause));
        setLedgerState(stateOf(cause));
      });
    return () => {
      alive = false;
    };
  }, [
    token,
    period,
    stateFilter,
    courseId,
    search,
    minMinor,
    maxMinor,
    retryTick,
  ]);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    api
      .listTeacherCourses(token)
      .then((result) => {
        if (alive) setCourses(result);
      })
      .catch(() => {
        if (alive) setCourses([]);
      });
    return () => {
      alive = false;
    };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    api
      .getFinanceTrend(token, 6)
      .then((result) => {
        if (alive) setTrend(result);
      })
      .catch(() => {
        if (alive) setTrend(null);
      });
    return () => {
      alive = false;
    };
  }, [token, retryTick]);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    api
      .getFinanceBreakdown(token, period)
      .then((result) => {
        if (alive) setBreakdown(result);
      })
      .catch(() => {
        if (alive) setBreakdown(null);
      });
    return () => {
      alive = false;
    };
  }, [token, period, retryTick]);

  // Row density is a display preference, remembered on this device.
  useEffect(() => {
    const stored = window.localStorage.getItem("sanad:finance:density");
    if (stored === "compact" || stored === "comfortable") setDensity(stored);
  }, []);

  function toggleDensity() {
    setDensity((previous) => {
      const next = previous === "comfortable" ? "compact" : "comfortable";
      window.localStorage.setItem("sanad:finance:density", next);
      return next;
    });
  }

  useEffect(() => {
    if (!token || !expandedId) {
      setDetail(null);
      return;
    }
    let alive = true;
    setDetail({ id: expandedId, state: "loading" });
    api
      .getFinanceTransactionDetail(token, expandedId)
      .then((result) => {
        if (alive)
          setDetail({ id: expandedId, state: "ready", detail: result });
      })
      .catch((cause) => {
        if (alive) {
          setDetail({
            id: expandedId,
            state: "error",
            error: errorMessage(cause),
          });
        }
      });
    return () => {
      alive = false;
    };
  }, [token, expandedId, detailRetryTick]);

  function retryDetail() {
    setDetailRetryTick((value) => value + 1);
  }

  async function loadMore() {
    if (!token || !ledger?.nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await api.getFinanceTransactions(token, {
        period,
        state: stateFilter,
        courseId: courseId || undefined,
        q: search || undefined,
        minMinor: minMinor || undefined,
        maxMinor: maxMinor || undefined,
        cursor: ledger.nextCursor,
      });
      setLedger((previous) =>
        previous ? { ...next, rows: [...previous.rows, ...next.rows] } : next,
      );
    } catch (cause) {
      setLedgerError(errorMessage(cause));
    } finally {
      setLoadingMore(false);
    }
  }

  async function exportCsv() {
    if (!token || exporting) return;
    setExporting(true);
    setExportNotice(null);
    try {
      const rows: FinanceTransactionRow[] = [];
      let cursor: string | undefined;
      let truncated = false;
      // The API caps a page at 100 rows; 20 pages is a deliberate export cap.
      for (let page = 0; page < 20; page += 1) {
        const result = await api.getFinanceTransactions(token, {
          period,
          state: stateFilter,
          courseId: courseId || undefined,
          q: search || undefined,
          minMinor: minMinor || undefined,
          maxMinor: maxMinor || undefined,
          cursor,
          limit: 100,
        });
        rows.push(...result.rows);
        if (!result.nextCursor) {
          cursor = undefined;
          break;
        }
        cursor = result.nextCursor;
        if (page === 19) truncated = true;
      }
      if (rows.length === 0) {
        setExportNotice("مفيش حركات للتصدير بالفلتر الحالي.");
        return;
      }
      downloadCsv(`sanad-finance-${period}.csv`, financeCsv(rows));
      setExportDone(true);
      window.setTimeout(() => setExportDone(false), 2200);
      setExportNotice(
        truncated
          ? `اتصدّر أول ${formatCount(rows.length, numerals)} حركة؛ الفلتر فيه أكتر من كده.`
          : `اتصدّر ${formatCount(rows.length, numerals)} حركة.`,
      );
    } catch (cause) {
      setExportNotice(errorMessage(cause));
    } finally {
      setExporting(false);
    }
  }

  function clearFilters() {
    setStateFilter("all");
    setCourseId("");
    setSearch("");
    setSearchInput("");
    setMinMinor("");
    setMaxMinor("");
    setMinInput("");
    setMaxInput("");
    setAmountError(null);
  }

  function shareLink() {
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = buildFilterUrl(base, {
      period,
      state: stateFilter,
      courseId,
      q: search,
      minMinor,
      maxMinor,
    });
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setLinkCopied(true);
        window.setTimeout(() => setLinkCopied(false), 1800);
      })
      .catch(() => {
        /* clipboard denied: the filters are already in the address bar */
      });
  }

  function toggleRow(id: string) {
    setExpandedId((previous) => (previous === id ? null : id));
  }

  /** KPI drill-down: filter the ledger to that money state and bring it into view. */
  function showLedger(state: StateFilter) {
    setStateFilter(state);
    setSearch("");
    setSearchInput("");
    setCourseId("");
    scrollToLedger();
  }

  /** Course drill-down from the breakdown panel. */
  function showCourse(courseId: string) {
    setCourseId(courseId);
    setStateFilter("all");
    setSearch("");
    setSearchInput("");
    scrollToLedger();
  }

  function scrollToLedger() {
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.requestAnimationFrame(() => {
      ledgerRef.current?.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start",
      });
    });
  }

  if (!token) {
    return (
      <div className={s.finance}>
        <StateCard
          icon={<PaymentsIcon size={22} />}
          title="سجّل الدخول أولًا"
          body="عشان تشوف كشف حسابك، لازم تكون داخل بحساب مدرس."
          action={
            <Link className={s.linkAction} href="/login">
              تسجيل الدخول
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <NumeralsContext.Provider value={numerals}>
      <div className={s.finance} data-finance-page="true">
        <div className={s.printHeader} aria-hidden>
          <p className={s.printBrand}>سند · كشف حساب المدرس</p>
          <p className={s.printMeta}>
            {userName} · {periodLabel(period, numerals)}
          </p>
          <p className={s.printDraft}>مسودة — مش كشف مختوم ومش فاتورة ضريبية</p>
        </div>
        <header className={s.head}>
          <div>
            <p className={s.eyebrow}>المالية</p>
            <h1 className={s.title}>كشف حسابك</h1>
            <p className={s.subtitle}>
              كل جنيه اتحصّل أو اترجع، من دفتر حسابات المنصة.
            </p>
          </div>
          <div className={s.period}>
            <button
              type="button"
              className={s.periodButton}
              onClick={() => setPeriod((value) => shiftPeriodKey(value, -1))}
              aria-label="الشهر السابق"
            >
              ›
            </button>
            <span className={s.periodLabel} aria-live="polite">
              {periodLabel(period, numerals)}
            </span>
            <button
              type="button"
              className={s.periodButton}
              onClick={() => setPeriod((value) => shiftPeriodKey(value, 1))}
              disabled={period >= periodToday}
              aria-label="الشهر التالي"
            >
              ‹
            </button>
          </div>
        </header>

        {offline ? (
          <div className={s.offlineBanner} role="status">
            <AlertIcon size={16} />
            أنت غير متصل. اللي ظاهر آخر نسخة معروفة، والتحديث هيستنى لما الاتصال
            يرجع.
          </div>
        ) : null}

        {overviewState === "loading" ? <OverviewSkeleton /> : null}

        {overviewState === "forbidden" ? (
          <StateCard
            icon={<ShieldAlertIcon size={22} />}
            title="مالكش صلاحية"
            body="الوصول لبيانات المالية متاح للمدرس صاحب المساحة فقط."
          />
        ) : null}

        {overviewState === "error" ? (
          <StateCard
            icon={<AlertIcon size={22} />}
            title="ما قدرناش نحمّل الملخص"
            body={overviewError ?? "حصل خطأ. جرّب تاني."}
            action={
              <button
                type="button"
                className={s.stateAction}
                onClick={() => setRetryTick((value) => value + 1)}
              >
                حاول تاني
              </button>
            }
          />
        ) : null}

        {overviewState === "ready" && overview ? (
          overview.hasActivity ? (
            <>
              <OverviewPanel
                overview={overview}
                trend={trend}
                breakdown={breakdown}
                activePeriod={period}
                onSelectPeriod={setPeriod}
                onExportCsv={exportCsv}
                exporting={exporting}
                exportDone={exportDone}
                exportNotice={exportNotice}
                onShowLedger={showLedger}
                onShowCourse={showCourse}
              />
            </>
          ) : (
            <>
              <section className={s.hero} aria-labelledby="finance-empty-hero">
                <p className={s.heroLabel} id="finance-empty-hero">
                  صافي التحصيل بعد المرتجعات
                </p>
                <p className={s.heroFigure}>
                  <Money value="0" />
                </p>
                <p className={s.heroDefinition}>
                  لسه مفيش حركات في الشهر ده. أول عملية دفع هتظهر هنا وهتتقرأ من
                  دفتر الحسابات مباشرة.
                </p>
                <EmptyJourney />
              </section>
            </>
          )
        ) : null}

        <section
          ref={ledgerRef}
          className={s.ledger}
          aria-labelledby="finance-ledger-title"
        >
          <div className={s.ledgerHead}>
            <h2 className={s.sectionTitle} id="finance-ledger-title">
              الحركات
            </h2>
            <div className={s.filters}>
              <div
                className={s.chipGroup}
                role="group"
                aria-label="فلترة بالحالة"
              >
                {STATE_FILTERS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`${s.chip} ${
                      stateFilter === option.value ? s.chipActive : ""
                    }`}
                    aria-pressed={stateFilter === option.value}
                    onClick={() => setStateFilter(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <form
                className={s.searchForm}
                onSubmit={(event) => {
                  event.preventDefault();
                  setSearch(searchInput.trim());
                }}
              >
                <input
                  ref={searchRef}
                  className={s.searchInput}
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="رقم الطلب أو اسم الكورس"
                  aria-label="بحث في الحركات"
                />
                {searchInput ? (
                  <button
                    type="button"
                    className={s.searchClear}
                    aria-label="مسح البحث"
                    onClick={() => {
                      setSearchInput("");
                      setSearch("");
                      searchRef.current?.focus();
                    }}
                  >
                    ×
                  </button>
                ) : null}
                <button className={s.searchButton} type="submit">
                  بحث
                </button>
              </form>

              {courses.length > 0 ? (
                <select
                  className={s.select}
                  value={courseId}
                  onChange={(event) => setCourseId(event.target.value)}
                  aria-label="فلترة بالكورس"
                >
                  <option value="">كل الكورسات</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>
              ) : null}

              <form
                className={s.amountForm}
                onSubmit={applyAmountRange}
                aria-label="فلترة بالمبلغ بالجنيه"
              >
                <input
                  className={s.amountInput}
                  inputMode="decimal"
                  placeholder="من (جنيه)"
                  value={minInput}
                  onChange={(event) => setMinInput(event.target.value)}
                  aria-label="أقل مبلغ بالجنيه"
                  aria-invalid={Boolean(amountError)}
                />
                <input
                  className={s.amountInput}
                  inputMode="decimal"
                  placeholder="إلى (جنيه)"
                  value={maxInput}
                  onChange={(event) => setMaxInput(event.target.value)}
                  aria-label="أكبر مبلغ بالجنيه"
                  aria-invalid={Boolean(amountError)}
                />
                <button className={s.searchButton} type="submit">
                  تطبيق
                </button>
                {amountError ? (
                  <span className={s.amountError} role="alert">
                    {amountError}
                  </span>
                ) : null}
              </form>

              {filtersActive ? (
                <button
                  type="button"
                  className={s.clearFilter}
                  onClick={clearFilters}
                >
                  مسح الفلتر
                </button>
              ) : null}

              <details className={s.viewOptions}>
                <summary className={s.viewOptionsSummary}>خيارات العرض</summary>
                <div className={s.viewOptionsBody}>
                  <button
                    type="button"
                    className={s.shareLink}
                    onClick={shareLink}
                    aria-live="polite"
                  >
                    {linkCopied ? (
                      <>
                        <CheckIcon size={13} /> تم نسخ الرابط
                      </>
                    ) : (
                      "نسخ رابط الفلتر"
                    )}
                  </button>

                  <button
                    type="button"
                    className={s.densityToggle}
                    onClick={toggleDensity}
                    aria-pressed={density === "compact"}
                  >
                    {density === "compact" ? "عرض مريح" : "عرض مضغوط"}
                  </button>

                  <button
                    type="button"
                    className={s.densityToggle}
                    onClick={toggleNumerals}
                    aria-pressed={numerals === "arab"}
                    title="تبديل شكل الأرقام بين الغربية والعربية-الهندية"
                  >
                    {numerals === "latn" ? "الأرقام: 123" : "الأرقام: ١٢٣"}
                  </button>
                </div>
              </details>
            </div>
          </div>

          {savedViews.length > 0 || filtersActive ? (
            <div className={s.savedViews} aria-label="عروض محفوظة">
              {savedViews.map((view) => (
                <span className={s.savedChip} key={view.id}>
                  <button
                    type="button"
                    className={s.savedChipApply}
                    onClick={() => applyView(view)}
                  >
                    {view.name}
                  </button>
                  <button
                    type="button"
                    className={s.savedChipRemove}
                    onClick={() => removeView(view.id)}
                    aria-label={`حذف العرض المحفوظ ${view.name}`}
                  >
                    ×
                  </button>
                </span>
              ))}
              <form
                className={s.saveForm}
                onSubmit={(event) => {
                  event.preventDefault();
                  saveCurrentView();
                }}
              >
                <input
                  className={s.viewNameInput}
                  value={viewName}
                  onChange={(event) => setViewName(event.target.value)}
                  placeholder="اسم العرض المحفوظ"
                  aria-label="اسم العرض المحفوظ"
                  maxLength={40}
                />
                <button
                  type="submit"
                  className={s.saveButton}
                  disabled={!viewName.trim()}
                >
                  حفظ العرض
                </button>
              </form>
            </div>
          ) : null}

          {ledgerState === "ready" && ledger ? (
            <p className={s.totalsLine} aria-live="polite">
              المعروض: محصّل{" "}
              <bdi>{formatMoneyMinor(ledger.totals.collectedMinor)}</bdi> ·
              مرتجع <bdi>{formatMoneyMinor(ledger.totals.refundedMinor)}</bdi> ·
              صافي{" "}
              <bdi>{formatMoneyMinor(ledger.totals.netAfterRefundsMinor)}</bdi>{" "}
              (
              {formatCount(
                ledger.totals.captureCount + ledger.totals.refundCount,
              )}{" "}
              حركة) — الأرقام دي بتتحسب على الفلتر الحالي.
            </p>
          ) : null}

          {ledgerState === "loading" ? <LedgerSkeleton /> : null}

          {ledgerState === "forbidden" ? (
            <StateCard
              icon={<ShieldAlertIcon size={22} />}
              title="مالكش صلاحية"
              body="الوصول لحركات المالية متاح للمدرس صاحب المساحة فقط."
            />
          ) : null}

          {ledgerState === "error" ? (
            <StateCard
              icon={<AlertIcon size={22} />}
              title="ما قدرناش نحمّل الحركات"
              body={ledgerError ?? "حصل خطأ. جرّب تاني."}
              action={
                <button
                  type="button"
                  className={s.stateAction}
                  onClick={() => setRetryTick((value) => value + 1)}
                >
                  حاول تاني
                </button>
              }
            />
          ) : null}

          {ledgerState === "ready" && ledger && ledger.rows.length === 0 ? (
            <StateCard
              icon={<InboxIcon size={22} />}
              title={
                filtersActive
                  ? "مفيش نتائج للفلتر ده"
                  : "مفيش حركات في الشهر ده"
              }
              body={
                filtersActive
                  ? "جرّب تشيل الفلتر أو تغيّر الشهر."
                  : "أول عملية دفع هتظهر هنا."
              }
              action={
                filtersActive ? (
                  <button
                    type="button"
                    className={s.stateAction}
                    onClick={clearFilters}
                  >
                    مسح الفلتر
                  </button>
                ) : undefined
              }
            />
          ) : null}

          {ledgerState === "ready" && ledger && ledger.rows.length > 0 ? (
            <>
              <div className={s.tableWrap} data-density={density}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th scope="col">التاريخ</th>
                      <th scope="col">الوصف</th>
                      <th scope="col">النوع</th>
                      <th scope="col">المبلغ</th>
                      <th scope="col">الطلب</th>
                      <th scope="col">حالة الدفعة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.rows.map((row) => {
                      const open = expandedId === row.id;
                      return (
                        <RowGroup
                          key={row.id}
                          row={row}
                          open={open}
                          detail={detail}
                          onToggle={() => toggleRow(row.id)}
                          onRetryDetail={retryDetail}
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className={s.cards}>
                {groupRowsByDay(ledger.rows).map((group) => (
                  <section className={s.dayGroup} key={group.key}>
                    <h3 className={s.dayHeading}>
                      <span>{group.label}</span>
                      <span className={s.dayCount}>
                        {formatCount(group.rows.length, numerals)} حركة
                      </span>
                    </h3>
                    {group.rows.map((row) => {
                      const open = expandedId === row.id;
                      return (
                        <article className={s.card} key={row.id}>
                          <div className={s.cardTop}>
                            <span
                              className={`${s.kindChip} ${
                                row.kind === "CAPTURE"
                                  ? s.kindCapture
                                  : s.kindRefund
                              }`}
                            >
                              {transactionKindLabel(row.kind)}
                            </span>
                            <span className={s.cardDate}>
                              {formatFinanceDate(row.occurredAt, numerals)}
                            </span>
                          </div>
                          <p className={s.cardDescription}>{row.description}</p>
                          <div className={s.cardBottom}>
                            <Money
                              value={row.amountMinor}
                              direction={row.direction}
                              className={
                                row.direction === "IN"
                                  ? s.amountIn
                                  : s.amountOut
                              }
                            />
                            <button
                              type="button"
                              className={s.cardToggle}
                              aria-expanded={open}
                              data-ledger-toggle="true"
                              onKeyDown={moveLedgerFocus}
                              onClick={() => toggleRow(row.id)}
                            >
                              {open ? "إخفاء التفاصيل" : "التفاصيل"}
                            </button>
                          </div>
                          {open ? (
                            <div className={s.cardDetail}>
                              <RowDetails
                                row={row}
                                detail={detail}
                                onRetry={retryDetail}
                              />
                            </div>
                          ) : null}
                        </article>
                      );
                    })}
                  </section>
                ))}
              </div>

              {ledger.nextCursor ? (
                <button
                  type="button"
                  className={s.loadMore}
                  onClick={loadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? "جاري التحميل…" : "عرض حركات أقدم"}
                </button>
              ) : null}
            </>
          ) : null}
        </section>

        <p className={s.footerNote}>
          ده كشف حساب مش فاتورة ضريبية. كل الأرقام من دفتر الحسابات؛ العمولة
          والتحويلات مش متتبعة لسه، ومفيش رقم تقديري بيتعرض مكانهم. الكشوف
          المختومة هتظهر هنا بعد أول إغلاق فترة.
        </p>

        <div className={s.printFooter} aria-hidden>
          <span>سند · كشف حساب المدرس</span>
          <span>
            {overview
              ? `آخر تحديث ${formatFinanceDateTime(overview.asOf, numerals)}`
              : ""}
          </span>
          <span>مش فاتورة ضريبية · الأرقام من دفتر الحسابات</span>
        </div>
      </div>
    </NumeralsContext.Provider>
  );
}

function RowGroup({
  row,
  open,
  detail,
  onToggle,
  onRetryDetail,
}: {
  row: FinanceTransactionRow;
  open: boolean;
  detail: DetailState;
  onToggle: () => void;
  onRetryDetail: () => void;
}) {
  const numerals = useNumerals();
  return (
    <>
      <tr
        className={s.rowMain}
        data-open={open ? "true" : "false"}
        onClick={onToggle}
      >
        <td>
          <button
            type="button"
            className={s.rowButton}
            aria-expanded={open}
            aria-controls={`tx-detail-${row.id}`}
            data-ledger-toggle="true"
            onKeyDown={moveLedgerFocus}
            onClick={(event) => {
              event.stopPropagation();
              onToggle();
            }}
          >
            <ChevronDownIcon
              size={14}
              className={`${s.chevron} ${open ? s.chevronOpen : ""}`}
            />
            <span>{formatFinanceDate(row.occurredAt, numerals)}</span>
          </button>
        </td>
        <td className={s.descriptionCell}>
          {row.description}
          {row.orderNumber ? (
            <span className={s.orderRef}>{row.orderNumber}</span>
          ) : null}
        </td>
        <td>
          <span
            className={`${s.kindChip} ${
              row.kind === "CAPTURE" ? s.kindCapture : s.kindRefund
            }`}
          >
            {transactionKindLabel(row.kind)}
          </span>
        </td>
        <td
          className={`${s.amountCell} ${row.direction === "IN" ? s.amountIn : s.amountOut}`}
        >
          <Money value={row.amountMinor} direction={row.direction} />
        </td>
        <td>
          <bdi dir="ltr">{row.orderNumber ?? "—"}</bdi>
        </td>
        <td>{paymentStatusLabel(row.paymentStatus) ?? "—"}</td>
      </tr>
      {open ? (
        <tr className={s.detailRow} id={`tx-detail-${row.id}`}>
          <td colSpan={TABLE_COLUMNS}>
            <RowDetails row={row} detail={detail} onRetry={onRetryDetail} />
          </td>
        </tr>
      ) : null}
    </>
  );
}
