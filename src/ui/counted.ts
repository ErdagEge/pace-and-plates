/** "1 set" or "3 sets" */
export const counted = (amount: number, one: string) =>
  `${amount} ${amount === 1 ? one : `${one}s`}`;
