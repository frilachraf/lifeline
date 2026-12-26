import { CalendarScreen, readCalendarParams } from "@lifeline/features";
import type { Metadata } from "next";
import { getProfile, getRepository } from "@/lib/repository";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const params = readCalendarParams(await searchParams);
  const [profile, memories] = await Promise.all([getProfile(), (await getRepository()).list()]);
  return <CalendarScreen {...params} memories={memories} birthday={profile.birthday} />;
}
