# PHASE 3 — Auth (WO-030 → WO-033)

> **Builder: read `docs/HANDOFF.md` first** — especially rule 3 (🚫 never rewrite git history) and rule 4 (🔌 Prisma 7 driver adapter). Conventions come from `docs/API-CONTRACT.md`; copy shapes verbatim.
>
> **Reminders:** ESM (`.js` imports). Domain layer stays framework-free. Commit each failing test as RED *before* its implementation, per piece, in order. Co-author trailer on every commit.

## 📋 PROGRESS TRACKER (tick as you go)
```
[ ] WO-030 Register (User entity, ports, AuthService, argon2, filter, endpoint)
[ ] WO-031 Login + JWT
[ ] WO-032 Auth guard + Roles guard
[ ] WO-033 Admin bootstrap seed
[ ] PHASE GATE: npm run test:all green, typecheck + lint clean
```

## 🔒 Locked decisions (do not deviate)
- **Auth = `@nestjs/jwt` + custom guards + `argon2`.** Do NOT use `@nestjs/authentication`/`@nestjs/authorization` — we use explicit JWT for testability and transparency (ADR-005). Do NOT use the `nestjs-auth` skill's policy system.
- **Ports** (pure interfaces in `src/domain/ports`, no framework): `UserRepository`, `PasswordHasher`, `TokenSigner`, `IdGenerator`.
- **Errors** map to HTTP via one global `DomainExceptionFilter` (introduced here; WO-060 extends it) producing the contract envelope `{ error: { code, message } }`.
- Role is ALWAYS read from the **verified JWT**, never the request body.
- Password min length **8**. Hash with **argon2**. Never return/log the hash.

## Install
```
cd apps/api
npm install @nestjs/jwt argon2
```

## Target structure
```
src/domain/entities/user.ts
src/domain/ports/{user-repository,password-hasher,token-signer,id-generator}.ts
src/domain/errors/{email-taken,invalid-password,invalid-credentials}.error.ts
src/application/auth/auth.service.ts          # spec already authored (DO NOT MODIFY)
src/infrastructure/persistence/{user.mapper,prisma-user.repository}.ts
src/infrastructure/security/{argon2-password-hasher,jwt-token-signer,uuid-id-generator}.ts
src/interface/http/dto/{register.dto,login.dto}.ts
src/interface/http/auth.controller.ts
src/interface/http/filters/domain-exception.filter.ts
src/interface/http/guards/{jwt-auth.guard,roles.guard}.ts
src/interface/http/decorators/{roles,current-user,public}.ts
src/modules/auth.module.ts
```

---

## WO-030 — Register

**Authored spec (DO NOT MODIFY):** `src/application/auth/auth.service.spec.ts`. Commit it as RED first, then implement until green.

### Domain pieces (pure TypeScript)

`src/domain/entities/user.ts`
```ts
import type { Email } from '../value-objects/email.js';

export type UserRole = 'user' | 'admin';

interface UserState {
  id: string;
  email: Email;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
}

export class User {
  private constructor(private readonly state: UserState) {}

  /** New registration — always role 'user' (no self-granted admin). */
  static register(props: { id: string; email: Email; passwordHash: string; createdAt: Date }): User {
    return new User({ ...props, role: 'user' });
  }

  static rehydrate(props: UserState): User {
    return new User({ ...props });
  }

  get id(): string { return this.state.id; }
  get email(): Email { return this.state.email; }
  get passwordHash(): string { return this.state.passwordHash; }
  get role(): UserRole { return this.state.role; }
  get createdAt(): Date { return this.state.createdAt; }
}
```

Ports (`src/domain/ports/*.ts`):
```ts
// user-repository.ts
import type { User } from '../entities/user.js';
import type { Email } from '../value-objects/email.js';
export interface UserRepository {
  create(user: User): Promise<void>;
  findByEmail(email: Email): Promise<User | null>;
  findById(id: string): Promise<User | null>;
}
```
```ts
// password-hasher.ts
export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, hash: string): Promise<boolean>;
}
```
```ts
// token-signer.ts
export interface TokenPayload { sub: string; role: string; }
export interface TokenSigner { sign(payload: TokenPayload): string; }
```
```ts
// id-generator.ts
export interface IdGenerator { generate(): string; }
```

Errors (each `extends DomainError`): `email-taken.error.ts` → `EmailTakenError`, `invalid-password.error.ts` → `InvalidPasswordError`, `invalid-credentials.error.ts` → `InvalidCredentialsError`.

### Application — `src/application/auth/auth.service.ts`
Implement to pass the authored spec. Exact shape:
```ts
import { User } from '../../domain/entities/user.js';
import { Email } from '../../domain/value-objects/email.js';
import type { Clock } from '../../domain/ports/clock.js';
import type { UserRepository } from '../../domain/ports/user-repository.js';
import type { PasswordHasher } from '../../domain/ports/password-hasher.js';
import type { TokenSigner } from '../../domain/ports/token-signer.js';
import type { IdGenerator } from '../../domain/ports/id-generator.js';
import { EmailTakenError } from '../../domain/errors/email-taken.error.js';
import { InvalidPasswordError } from '../../domain/errors/invalid-password.error.js';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error.js';

const MIN_PASSWORD_LENGTH = 8;

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenSigner,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async register(email: string, password: string): Promise<User> {
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new InvalidPasswordError('Password must be at least 8 characters');
    }
    const emailVo = Email.of(email); // throws InvalidEmailError (→400) on bad format
    if (await this.users.findByEmail(emailVo)) {
      throw new EmailTakenError('Email already registered');
    }
    const passwordHash = await this.hasher.hash(password);
    const user = User.register({
      id: this.ids.generate(),
      email: emailVo,
      passwordHash,
      createdAt: this.clock.now(),
    });
    await this.users.create(user);
    return user;
  }

  async login(email: string, password: string): Promise<{ accessToken: string; user: User }> {
    const emailVo = Email.of(email);
    const user = await this.users.findByEmail(emailVo);
    // Same error for "no such user" and "wrong password" — no enumeration.
    if (!user || !(await this.hasher.verify(password, user.passwordHash))) {
      throw new InvalidCredentialsError('Invalid email or password');
    }
    const accessToken = this.tokens.sign({ sub: user.id, role: user.role });
    return { accessToken, user };
  }
}
```

### Infrastructure
```ts
// infrastructure/security/argon2-password-hasher.ts
import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';
import type { PasswordHasher } from '../../domain/ports/password-hasher.js';
@Injectable()
export class Argon2PasswordHasher implements PasswordHasher {
  hash(plain: string): Promise<string> { return argon2.hash(plain); }
  verify(plain: string, hash: string): Promise<boolean> { return argon2.verify(hash, plain); }
}
```
```ts
// infrastructure/security/uuid-id-generator.ts
import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { IdGenerator } from '../../domain/ports/id-generator.js';
@Injectable()
export class UuidIdGenerator implements IdGenerator {
  generate(): string { return randomUUID(); }
}
```
`infrastructure/persistence/user.mapper.ts` + `prisma-user.repository.ts`: mirror the Event/Booking repos. Map `row.email` → `Email.of(...)`, `row.role` → UserRole, use `User.rehydrate`. Inject `PrismaService`.

### Interface — error envelope + endpoint
`src/interface/http/filters/domain-exception.filter.ts` — maps domain errors → HTTP + envelope:
```ts
import { ExceptionFilter, Catch, ArgumentsHost, HttpStatus } from '@nestjs/common';
import { DomainError } from '../../../domain/errors/domain-error.js';
import { EmailTakenError } from '../../../domain/errors/email-taken.error.js';
import { InvalidPasswordError } from '../../../domain/errors/invalid-password.error.js';
import { InvalidCredentialsError } from '../../../domain/errors/invalid-credentials.error.js';
import { InvalidEmailError } from '../../../domain/errors/invalid-email.error.js';

const MAP: Array<{ type: new (...a: any[]) => DomainError; status: number; code: string }> = [
  { type: EmailTakenError, status: HttpStatus.CONFLICT, code: 'EMAIL_TAKEN' },
  { type: InvalidPasswordError, status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
  { type: InvalidEmailError, status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
  { type: InvalidCredentialsError, status: HttpStatus.UNAUTHORIZED, code: 'UNAUTHORIZED' },
];

@Catch(DomainError)
export class DomainExceptionFilter implements ExceptionFilter {
  catch(error: DomainError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    const match = MAP.find((m) => error instanceof m.type);
    const status = match?.status ?? HttpStatus.UNPROCESSABLE_ENTITY;
    const code = match?.code ?? 'DOMAIN_ERROR';
    res.status(status).json({ error: { code, message: error.message } });
  }
}
```
> WO-060 will extend this MAP with the event/booking errors. Register it globally via `APP_FILTER` in a module, or `app.useGlobalFilters(new DomainExceptionFilter())` in `main.ts`.

`dto/register.dto.ts` (class-validator): `email` (IsEmail), `password` (IsString, MinLength(8)). `whitelist` is already on globally, so extra fields (e.g. `role`) are stripped — a client CANNOT set role.

`auth.controller.ts`:
```ts
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    const user = await this.auth.register(dto.email, dto.password);
    return { id: user.id, email: user.email.value, role: user.role, createdAt: user.createdAt };
  }
}
```
(`@Public()` is defined in WO-032; for WO-030 alone you can register without the global guard yet.)

### Wire `AuthModule`
Bind the port interfaces to implementations using Nest provider tokens (interfaces don't exist at runtime), e.g.:
```ts
providers: [
  AuthService,
  { provide: 'UserRepository', useClass: PrismaUserRepository },
  { provide: 'PasswordHasher', useClass: Argon2PasswordHasher },
  { provide: 'TokenSigner', useClass: JwtTokenSigner },
  { provide: 'IdGenerator', useClass: UuidIdGenerator },
  { provide: 'Clock', useClass: SystemClock },
]
```
and inject with `@Inject('UserRepository')` etc. (AuthService is plain-constructed in its unit test, but Nest-injected in the app — keep the constructor parameter ORDER identical to the spec: users, hasher, tokens, clock, ids.)

### Integration (e2e) — `test/integration/auth-register.int.spec.ts`
Write RED first. Boot the real app against the test container:
```ts
// in beforeAll, BEFORE creating the app:
process.env.DATABASE_URL = inject('databaseUrl');
process.env.JWT_SECRET = 'test-secret';
const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
app = moduleRef.createNestApplication();
app.setGlobalPrefix('api');
app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
app.useGlobalFilters(new DomainExceptionFilter());
await app.init();
```
Assert with Supertest: register valid → 201 `{id,email,role:'user',createdAt}` and **no passwordHash** in body; duplicate email → 409 `{error:{code:'EMAIL_TAKEN'}}`; short password → 400 `VALIDATION_ERROR`; `role:'admin'` in body is ignored (result role is `'user'`).

**Commit:** RED (spec) then GREEN (impl), per the HANDOFF rule.

---

## WO-031 — Login + JWT

`infrastructure/security/jwt-token-signer.ts`:
```ts
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { TokenSigner, TokenPayload } from '../../domain/ports/token-signer.js';
@Injectable()
export class JwtTokenSigner implements TokenSigner {
  constructor(private readonly jwt: JwtService) {}
  sign(payload: TokenPayload): string { return this.jwt.sign(payload); }
}
```
In `AuthModule`, register `JwtModule.register({ secret: process.env.JWT_SECRET, signOptions: { expiresIn: process.env.JWT_EXPIRES_IN ?? '1h' } })`.

`login.dto.ts`: `email` (IsEmail), `password` (IsString). `auth.controller.ts` add:
```ts
@Public()
@Post('login')
async login(@Body() dto: LoginDto) {
  const { accessToken, user } = await this.auth.login(dto.email, dto.password);
  return { accessToken, user: { id: user.id, email: user.email.value, role: user.role, createdAt: user.createdAt } };
}
```
The `AuthService.login` logic is already covered by the authored unit spec. Add an e2e `auth-login.int.spec.ts` (RED first): correct creds → 200 with `accessToken` + user; wrong password → 401 `UNAUTHORIZED`; unknown email → 401 (same body).

---

## WO-032 — Auth guard + Roles guard (🔴 reviewed)

Decorators (`src/interface/http/decorators/`):
```ts
// public.ts
import { SetMetadata } from '@nestjs/common';
export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);
```
```ts
// roles.ts
import { SetMetadata } from '@nestjs/common';
export const ROLES = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES, roles);
```
```ts
// current-user.ts
import { createParamDecorator, ExecutionContext } from '@nestjs/common';
export const CurrentUser = createParamDecorator(
  (_data, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().user,
);
```

`jwt-auth.guard.ts` — verifies the bearer token, attaches `request.user = { id: payload.sub, role: payload.role }`, honors `@Public()`:
```ts
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;
    const req = context.switchToHttp().getRequest();
    const header: string = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new UnauthorizedException();
    try {
      const payload = this.jwt.verify(token, { secret: process.env.JWT_SECRET });
      req.user = { id: payload.sub, role: payload.role };
      return true;
    } catch { throw new UnauthorizedException(); }
  }
}
```
`roles.guard.ts` — reads required roles from `@Roles()`, compares to `request.user.role` (from the verified token, NEVER the body):
```ts
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext): boolean {
    const required: string[] | undefined = this.reflector.getAllAndOverride(ROLES, [context.getHandler(), context.getClass()]);
    if (!required || required.length === 0) return true;
    const { user } = context.switchToHttp().getRequest();
    if (!user || !required.includes(user.role)) throw new ForbiddenException();
    return true;
  }
}
```
Register both globally (order matters — auth first, then roles) via `APP_GUARD` in `AuthModule` (or AppModule). `UnauthorizedException`/`ForbiddenException` should be rendered in the contract envelope — either let the DomainExceptionFilter also handle HttpException, or add a small HttpException branch. Keep the body `{ error: { code: 'UNAUTHORIZED'|'FORBIDDEN', message } }`.

**e2e `guards.int.spec.ts` (RED first):** add a temporary protected test route (or use a real one): no token → 401; valid token → 200; `@Roles('admin')` route with a user token → 403; with an admin token → 200; tampered/garbage token → 401.

---

## WO-033 — Admin bootstrap

`prisma/seed.ts` — idempotent admin creation:
```ts
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import argon2 from 'argon2';
import { randomUUID } from 'node:crypto';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL;
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!email || !password) { console.log('No admin bootstrap env set; skipping.'); return; }
  const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (existing) { console.log('Admin already exists; skipping.'); return; }
  await prisma.user.create({
    data: { id: randomUUID(), email: email.toLowerCase(), passwordHash: await argon2.hash(password), role: 'admin' },
  });
  console.log('Admin user created.');
}
main().finally(() => prisma.$disconnect());
```
Add an npm script to run it (TS/ESM): `"db:seed": "node --import tsx prisma/seed.ts"` (install `tsx` as a devDependency if not present). Document in README. Re-running must be a no-op.

---

## ✅ PHASE GATE
- [ ] `npm run test` (unit incl. `auth.service.spec.ts`) green; `npm run test:int` (e2e) green.
- [ ] `npm run typecheck` + `npm run lint` clean.
- [ ] `auth.service.spec.ts` unchanged (diff it).
- [ ] No `@nestjs`/`@prisma`/`argon2`/jwt import anywhere under `src/domain`.
- [ ] Register never returns `passwordHash`; a client cannot set `role`.
- [ ] Login gives identical 401 for unknown-email and wrong-password.
- [ ] Guards read role from the verified token; admin route 403s a normal user.
- [ ] History is append-only (no rebase/amend/reset); `package-lock.json` still tracked.

Report: commit hashes (RED/GREEN per piece), `npm run test:all` summary, confirm the authored spec is untouched.

## Do NOT
- Rewrite git history (rule 3). Only add commits.
- Put any framework/argon2/jwt import in `src/domain`.
- Modify `auth.service.spec.ts`.
- Trust `role` from the request body — only from the verified token.
- Batch specs after implementations — RED commit first, per piece.
