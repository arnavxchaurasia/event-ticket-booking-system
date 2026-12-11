export const EVENT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'other'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];
