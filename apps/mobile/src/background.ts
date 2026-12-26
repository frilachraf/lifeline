import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { getArchive } from "./archive";

const SYNC = "sync";

// Android starts this now and then, with a connection, also when the app is closed.
TaskManager.defineTask(SYNC, async () => {
  try {
    await (await getArchive()).sync();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    console.warn("Background sync failed", error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function startBackgroundSync() {
  if (await TaskManager.isTaskRegisteredAsync(SYNC)) return;
  await BackgroundTask.registerTaskAsync(SYNC, { minimumInterval: 60 });
}
