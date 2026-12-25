import { Sticker } from "./marks";

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Sticker name="loop" />
      <span className="font-hand text-[40px] leading-none">lifeline.</span>
    </span>
  );
}
