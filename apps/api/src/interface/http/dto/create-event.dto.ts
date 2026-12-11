import { IsIn, IsInt, IsISO8601, IsNotEmpty, IsString, Min } from 'class-validator';
import { EVENT_CATEGORIES, type EventCategory } from '../../../domain/value-objects/event-category.js';

export class CreateEventDto {
  @IsString()
  @IsNotEmpty()
  eventCode: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  venue: string;

  @IsIn(EVENT_CATEGORIES)
  category: EventCategory;

  @IsISO8601()
  startsAt: string;

  @IsInt()
  @Min(0)
  priceCents: number;

  @IsInt()
  @Min(1)
  seatsTotal: number;
}
