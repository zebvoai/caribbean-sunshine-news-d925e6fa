export const headlineLimit = (unlocked: boolean) => unlocked ? 200 : 60;
export const headlineFits = (title: string, unlocked: boolean) => title.trim().length <= headlineLimit(unlocked);
