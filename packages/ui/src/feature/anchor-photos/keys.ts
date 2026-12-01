export const anchorPhotoKeyFactory = {
  // Under the highline key, so refreshing a highline refreshes its photos.
  all: ({ highlineID }: { highlineID: string }) =>
    ["highline", highlineID, "anchorPhotos"] as const,
};
