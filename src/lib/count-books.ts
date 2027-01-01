export const countBooks = (count: number): string =>
  count === 1 ? "1 book" : `${count.toLocaleString()} books`
