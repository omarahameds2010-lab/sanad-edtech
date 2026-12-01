export function CourseSkeleton({ count = 1 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <article className="cat-card cat-skeleton" key={i} aria-hidden="true">
          <div className="cat-cover cat-skeleton-block" />
          <div className="cat-card-body">
            <span className="cat-skeleton-line" style={{ width: "40%" }} />
            <span className="cat-skeleton-line" style={{ width: "82%", height: 18 }} />
            <span className="cat-skeleton-line" style={{ width: "95%" }} />
            <span className="cat-skeleton-line" style={{ width: "60%" }} />
            <span className="cat-skeleton-line" style={{ width: "100%", height: 28, marginTop: 16 }} />
            <span className="cat-skeleton-line" style={{ width: "45%", height: 32, marginTop: 14 }} />
          </div>
        </article>
      ))}
    </>
  );
}
