import { expect } from 'chai';
import sinon from 'sinon';

const Note = require('../../dist/models/Note').default as {
  findOne(filter: unknown): unknown;
  find(filter: unknown): unknown;
  create(input: unknown): Promise<unknown>;
  findOneAndUpdate(...args: unknown[]): unknown;
  deleteOne(filter: unknown): Promise<{ deletedCount: number }>;
};
const User = require('../../dist/models/User').default as {
  findOne(filter: unknown): unknown;
  findById(id: string): unknown;
};
const noteRepository: typeof import('../../src/repositories/noteRepository') =
  require('../../dist/repositories/noteRepository');
const userRepository: typeof import('../../src/repositories/userRepository') =
  require('../../dist/repositories/userRepository');

const query = (result: unknown) => ({
  sort: sinon.stub().returnsThis(),
  skip: sinon.stub().returnsThis(),
  limit: sinon.stub().returnsThis(),
  select: sinon.stub().returnsThis(),
  lean: sinon.stub().resolves(result),
});

describe('repositories', () => {
  afterEach(() => sinon.restore());

  it('findById scopes the note query to the owner', async () => {
    const find = sinon.stub(Note, 'findOne').returns(query({ _id: 'n1' }) as never);
    await noteRepository.findById('n1', 'u1');
    expect(find.firstCall.args[0]).to.deep.equal({ _id: 'n1', user: 'u1' });
  });

  it('findAllByUser always filters by user', async () => {
    const find = sinon.stub(Note, 'find').returns(query([]) as never);
    await noteRepository.findAllByUser('u1');
    expect(find.firstCall.args[0]).to.deep.equal({ user: 'u1' });
  });

  it('escapes regex characters in search terms', async () => {
    const find = sinon.stub(Note, 'find').returns(query([]) as never);
    await noteRepository.findAllByUser('u1', 'a.b');
    const filter = find.firstCall.args[0] as { $or: Array<{ title: RegExp }> };
    const pattern = filter.$or[0]?.title;
    expect(pattern?.test('a.b')).to.equal(true);
    expect(pattern?.test('axb')).to.equal(false);
  });

  it('create stores the owner and returns a plain object', async () => {
    const create = sinon.stub(Note, 'create').resolves({
      toObject: () => ({ _id: '9' }),
    });
    const note = await noteRepository.create({ userId: 'u1', title: 'T', content: '' });
    expect(create.firstCall.args[0]).to.deep.equal({ user: 'u1', title: 'T', content: '' });
    expect(note).to.deep.equal({ _id: '9' });
  });

  it('update scopes changes to the owner', async () => {
    const update = sinon
      .stub(Note, 'findOneAndUpdate')
      .returns(query({ _id: 'n1', title: 'New' }) as never);
    await noteRepository.update('n1', 'u1', { title: 'New', content: '' });
    expect(update.firstCall.args[0]).to.deep.equal({ _id: 'n1', user: 'u1' });
  });

  it('update enforces expectedVersion and increments version', async () => {
    const update = sinon
      .stub(Note, 'findOneAndUpdate')
      .returns(query({ _id: 'n1', title: 'New', version: 2 }) as never);
    await noteRepository.update('n1', 'u1', {
      title: 'New',
      content: '',
      expectedVersion: 1,
    });
    expect(update.firstCall.args[0]).to.deep.equal({
      _id: 'n1',
      user: 'u1',
      version: 1,
    });
    expect(update.firstCall.args[1]).to.deep.equal({
      $set: { title: 'New', content: '' },
      $inc: { version: 1 },
    });
  });

  it('remove scopes the delete to the owner', async () => {
    const del = sinon.stub(Note, 'deleteOne').resolves({ deletedCount: 1 });
    const count = await noteRepository.remove('n1', 'u1');
    expect(count).to.equal(1);
    expect(del.firstCall.args[0]).to.deep.equal({ _id: 'n1', user: 'u1' });
  });

  it('findByEmail asks for the password hash', async () => {
    const q = query({ _id: 'u1' });
    const find = sinon.stub(User, 'findOne').returns(q as never);
    await userRepository.findByEmail('a@a.com');
    expect(q.select.calledWith('+passwordHash')).to.equal(true);
    expect(find.firstCall.args[0]).to.deep.equal({ email: 'a@a.com' });
  });

  it('findById does not ask for the password hash', async () => {
    const q = query({ _id: 'u1' });
    sinon.stub(User, 'findById').returns(q as never);
    await userRepository.findById('u1');
    expect(q.select.called).to.equal(false);
  });
});
