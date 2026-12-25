import { PaperNote, Sticker, TapedPhoto, Wordmark } from "@lifeline/ui";
import coast from "@lifeline/ui/assets/photos/coast.jpg";
import Image from "next/image";
import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(440px,1fr)_1.3fr]">
      <main className="mx-auto w-full max-w-[440px] px-[22px] py-6 lg:py-12">
        <Wordmark />
        <div className="mt-8 lg:mt-16">{children}</div>
      </main>
      <aside
        aria-hidden="true"
        className="relative hidden items-center justify-center overflow-hidden border-l border-rule bg-paper lg:flex"
      >
        <div className="relative h-[460px] w-[520px]">
          <TapedPhoto
            caption="Summer at the coast"
            className="absolute top-4 left-4 w-72 -rotate-4"
          >
            <Image src={coast} alt="" className="size-full object-cover" priority />
          </TapedPhoto>
          <PaperNote title="The first journal" className="absolute top-44 right-0 w-48 rotate-4">
            Started writing things down. Mostly little things.
          </PaperNote>
          <Sticker name="spark" size={40} className="absolute top-20 right-24" />
          <div className="absolute inset-x-0 bottom-12 border-t border-ink">
            <div className="flex justify-between px-6 font-hand text-[22px]">
              {["2004", "2011", "2018", "2026"].map((year) => (
                <span key={year} className="relative pt-3">
                  <span className="absolute -top-[7px] left-1/2 h-[14px] w-px bg-ink" />
                  {year}
                </span>
              ))}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
