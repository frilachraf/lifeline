export function PageTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="border-b border-rule pb-5">
      <h1 className="font-display text-[42px] leading-[1.15] text-balance">{title}</h1>
      <p className="mt-1 font-hand text-[22px] leading-tight">{subtitle}</p>
    </div>
  );
}
