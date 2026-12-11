import { IsInt, Min } from 'class-validator';

export class BookTicketsDto {
  @IsInt()
  @Min(1)
  tickets: number;
}
