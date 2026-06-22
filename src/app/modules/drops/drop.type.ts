export type TCreateDrop = {
  title: string;
  totalStock: number;
  startsAt: string;
};

export type TDropResponse = {
  id: string;
  title: string;
  totalStock: number;
  availableStock: number;
  startsAt: Date;
  latestPurchasers: { username: string }[];
};
