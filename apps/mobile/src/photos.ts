import { fileProblem, isVideo } from "@lifeline/shared";
import { type Archive, localPath, localPreviewPath } from "@lifeline/sync-engine";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { getThumbnailAsync } from "expo-video-thumbnails";
import { importFile } from "./device";

const MAX_SIDE = 900;

/** A file that was chosen and is not part of a memory yet. */
export interface ChosenFile {
  id: string;
  uri: string;
  name: string;
  type: string;
  size: number;
  isSaved: boolean;
}

/** Opens Android's own photo picker, which needs no permission to see the whole gallery. */
export async function choosePhotos(): Promise<{ chosen: ChosenFile[]; problems: string[] }> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images", "videos"],
    allowsMultipleSelection: true,
    selectionLimit: 20,
    quality: 1,
  });
  const chosen: ChosenFile[] = [];
  const problems: string[] = [];
  for (const asset of result.assets ?? []) {
    try {
      const file = await toFile(asset);
      const problem = fileProblem(file);
      if (problem) problems.push(problem);
      else chosen.push(file);
    } catch (error) {
      console.warn("Unreadable file", error);
      problems.push(`${asset.fileName ?? "A file"} could not be read.`);
    }
  }
  return { chosen, problems };
}

async function toFile(asset: ImagePicker.ImagePickerAsset): Promise<ChosenFile> {
  const isFilm = asset.type === "video";
  let uri = asset.uri;
  let type = asset.mimeType ?? (isFilm ? "video/mp4" : "image/jpeg");
  let name = asset.fileName ?? `photo.${type.split("/")[1]}`;
  // Browsers cannot show HEIC, which some phones use for their photographs.
  if (/hei[cf]/i.test(type)) {
    const image = await ImageManipulator.manipulate(uri).renderAsync();
    ({ uri } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 }));
    type = "image/jpeg";
    name = name.replace(/\.hei[cf]$/i, ".jpg");
  }
  return { id: crypto.randomUUID(), uri, name, type, size: new File(uri).size, isSaved: false };
}

/** A small copy for cards. Null when there is none, and the original is shown instead. */
async function makePreview(file: ChosenFile): Promise<string | null> {
  try {
    const isFilm = isVideo({ fileType: file.type });
    const source = isFilm ? (await getThumbnailAsync(file.uri, { time: 0 })).uri : file.uri;
    let image = await ImageManipulator.manipulate(source).renderAsync();
    if (Math.max(image.width, image.height) > MAX_SIDE) {
      const size = image.width > image.height ? { width: MAX_SIDE } : { height: MAX_SIDE };
      image = await ImageManipulator.manipulate(source).resize(size).renderAsync();
    }
    return (await image.saveAsync({ format: SaveFormat.WEBP, compress: 0.82 })).uri;
  } catch (error) {
    console.warn("No preview", error);
    return null;
  }
}

/** Copies the file into the archive and queues it for the server. */
export async function addPhoto(archive: Archive, memoryId: string, file: ChosenFile) {
  const preview = await makePreview(file);
  await importFile(file.uri, localPath(memoryId, file.id, file.name));
  if (preview) await importFile(preview, localPreviewPath(memoryId, file.id));
  await archive.memories.recordFile(memoryId, {
    id: file.id,
    name: file.name,
    type: file.type,
    size: file.size,
    hasPreview: preview !== null,
  });
}
