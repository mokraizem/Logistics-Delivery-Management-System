/** What a time field holds, such as 13:30, in minutes after midnight. */
export const minutesOf = (time: FormDataEntryValue | null | undefined) => {
  const [h, min] = String(time).split(':').map(Number);
  return (h ?? 0) * 60 + (min ?? 0);
};
