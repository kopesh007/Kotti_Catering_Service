export function CategoryLabel({ tamil, english }: { tamil: string; english?: string }) {
  return (
    <>
      {tamil}
      {english ? <> <small className="customer-category-english" lang="en">({english})</small></> : null}
    </>
  );
}
