export type UserRole = 'user' | 'admin';

export type EventCategory =
  | 'concert'
  | 'conference'
  | 'sports'
  | 'theatre'
  | 'other';

export const EVENT_CATEGORIES: readonly EventCategory[] = [
  'concert',
  'conference',
  'sports',
  'theatre',
  'other',
];

export interface UserDto {
  id: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthResponseDto {
  accessToken: string;
  user: UserDto;
}

export interface EventDto {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  priceCents: number;
  seatsTotal: number;
  seatsAvailable: number;
  createdAt: string;
}

export interface EventPageDto {
  data: EventDto[];
  nextCursor: string | null;
}

export interface BookingDto {
  id: string;
  eventId: string;
  tickets: number;
  totalPriceCents: number;
  status: 'confirmed' | 'cancelled';
  createdAt: string;
  cancelledAt: string | null;
}
