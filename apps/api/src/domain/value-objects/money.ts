import { InvalidMoneyError } from "../errors/invalid-money.error.js";

export class Money {
  private readonly cents: number;

  private constructor(cents: number) {
    this.cents = cents;
  }

  static fromCents(cents: number): Money {
    if (!Number.isSafeInteger(cents) || cents < 0) {
      throw new InvalidMoneyError(`Invalid money: ${cents}`);
    }
    return new Money(cents);
  }

  toCents(): number {
    return this.cents;
  }

  multiply(factor: number): Money {
    if (!Number.isSafeInteger(factor) || factor < 0) {
      throw new InvalidMoneyError(`Invalid factor: ${factor}`);
    }
    return new Money(this.cents * factor);
  }

  equals(other: Money): boolean {
    return this.cents === other.cents;
  }

  format(): string {
    const major = Math.floor(this.cents / 100);
    const minor = this.cents % 100;
    return `${major}.${String(minor).padStart(2, "0")}`;
  }
}
