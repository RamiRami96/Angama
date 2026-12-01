export const requestKeys = {
  all: () => ['requests'] as const,
  list: (clubId: string) => ['requests', clubId] as const,
};
