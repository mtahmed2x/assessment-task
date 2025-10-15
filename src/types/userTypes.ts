export const UserStatus = {
  Active: "ACTIVE",
  Inactive: "INACTIVE",
  Suspended: "SUSPENDED",
} as const;

export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];

export interface User {
  userId: string;
  name: string;
  email: string;
  status: UserStatus;
  createdAt: string;
}

export interface CreateUserInput {
  name: string;
  email: string;
  status?: UserStatus;
}

export interface GetUsersArgs {
  search?: string;
  status?: UserStatus;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
  nextToken?: string;
}

export interface GetUsersResponse {
  users: User[];
  nextToken: string | null;
}
