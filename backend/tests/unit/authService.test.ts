import { expect } from 'chai';
import sinon from 'sinon';
import bcrypt from 'bcryptjs';
import { catchError } from '../helpers';

const userRepository = require('../../dist/repositories/userRepository') as {
  findByEmail(email: string): Promise<unknown>;
  findById(id: string): Promise<unknown>;
  create(input: unknown): Promise<unknown>;
};
const authService = require('../../dist/services/authService') as {
  register(input: { name: string; email: string; password: string }): Promise<void>;
  login(input: { email: string; password: string }): Promise<{ token: string; user: { email: string } }>;
  getProfile(id: string): Promise<unknown>;
};
const AppError = require('../../dist/utils/AppError').default as new (
  message: string,
  statusCode: number,
) => Error & { statusCode: number };

const ID = '507f1f77bcf86cd799439011';
const userDoc = (overrides: Record<string, unknown> = {}) => ({
  _id: ID,
  name: 'A',
  email: 'a@a.com',
  passwordHash: 'x',
  createdAt: new Date(),
  ...overrides,
});

describe('authService', () => {
  afterEach(() => sinon.restore());

  it('hashes the password and creates the user', async () => {
    const create = sinon.stub(userRepository, 'create').resolves(userDoc());
    await authService.register({ name: 'A', email: 'a@a.com', password: 'password123' });
    const input = create.firstCall.args[0] as { passwordHash: string };
    expect(input.passwordHash).to.not.equal('password123');
    expect(await bcrypt.compare('password123', input.passwordHash)).to.equal(true);
  });

  it('maps duplicate-email races to 409', async () => {
    sinon.stub(userRepository, 'create').rejects(Object.assign(new Error('dup'), { code: 11000 }));
    const error = await catchError(() =>
      authService.register({ name: 'A', email: 'a@a.com', password: 'password123' }),
    );
    expect((error as Error & { statusCode: number }).statusCode).to.equal(409);
  });

  it('returns user and token for valid credentials', async () => {
    const hash = await bcrypt.hash('password123', 4);
    sinon.stub(userRepository, 'findByEmail').resolves(userDoc({ passwordHash: hash }));
    const result = await authService.login({ email: 'a@a.com', password: 'password123' });
    expect(result.token).to.be.a('string');
    expect(result.user.email).to.equal('a@a.com');
  });

  it('throws 401 for a wrong password', async () => {
    const hash = await bcrypt.hash('password123', 4);
    sinon.stub(userRepository, 'findByEmail').resolves(userDoc({ passwordHash: hash }));
    const error = await catchError(() =>
      authService.login({ email: 'a@a.com', password: 'wrong' }),
    );
    expect((error as Error & { statusCode: number }).statusCode).to.equal(401);
  });

  it('throws 401 for an unknown email', async () => {
    sinon.stub(userRepository, 'findByEmail').resolves(null);
    const error = await catchError(() =>
      authService.login({ email: 'none@a.com', password: 'password123' }),
    );
    expect((error as Error & { statusCode: number }).statusCode).to.equal(401);
  });

  it('getProfile throws 404 when the user no longer exists', async () => {
    sinon.stub(userRepository, 'findById').resolves(null);
    const error = await catchError(() => authService.getProfile(ID));
    expect((error as Error & { statusCode: number }).statusCode).to.equal(404);
  });
});
