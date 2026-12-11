import { IsInt, Min } from 'class-validator';

export class AddSeatsDto {
  @IsInt()
  @Min(1)
  seats: number;
}
