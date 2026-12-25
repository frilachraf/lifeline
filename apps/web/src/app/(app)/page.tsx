import { groupByYear } from "@lifeline/shared";
import { MemoryLink } from "@/components/memory-link";
import { EmptyPage, Page } from "@/components/page";
import { getProfile, getRepository } from "@/lib/repository";
import { BirthdayForm } from "./birthday-form";

export default async function TimelinePage() {
  const profile = await getProfile();
  if (!profile.birthday) {
    return (
      <Page
        title={profile.fullName ? `Hello, ${profile.fullName}` : "Hello"}
        subtitle="A little archive of life, one moment at a time."
      >
        <BirthdayForm />
      </Page>
    );
  }

  const memories = await (await getRepository()).list();
  const years = groupByYear(memories);
  const span = [years.at(-1)?.year, years[0]?.year].filter(Boolean);
  return (
    <Page
      title="My timeline"
      subtitle="A little archive of life, one moment at a time."
      footer={
        <span>
          {memories.length} {memories.length === 1 ? "memory" : "memories"}
          {span.length > 0 && ` · ${[...new Set(span)].join("–")}`}
        </span>
      }
    >
      {years.length === 0 ? (
        <EmptyPage title="The first page is still blank">
          Add your first memory, however small. It will appear here.
        </EmptyPage>
      ) : (
        <>
          <p className="mb-4 font-hand text-[25px] leading-tight">latest pages first</p>
          <div className="ml-1 border-l border-ink">
            {years.map(({ year, memories }) => (
              <section
                key={year}
                aria-labelledby={`year-${year}`}
                className="relative pb-10 pl-5 lg:pl-8"
              >
                <span
                  aria-hidden="true"
                  className="absolute top-3 -left-[4.5px] size-2 rounded-full border border-ink bg-sheet"
                />
                <h2 id={`year-${year}`} className="mb-3 font-display text-[31px] leading-tight">
                  {year}
                </h2>
                <ul className="flex flex-col gap-8 lg:flex-row lg:flex-wrap lg:gap-10">
                  {memories.map((memory) => (
                    <li key={memory.id} className="w-full max-w-[300px] lg:w-[210px]">
                      <MemoryLink memory={memory} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
