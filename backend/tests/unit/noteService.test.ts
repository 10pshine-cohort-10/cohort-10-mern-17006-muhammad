import { expect } from 'chai';
import sinon from 'sinon';
import { catchError } from '../helpers';

interface NoteRecord {
  _id: string;
  title: string;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

const noteRepository = require('../../dist/repositories/noteRepository') as {
  findById(id: string, userId: string): Promise<NoteRecord | null>;
  findAllByUser(userId: string, search?: string): Promise<NoteRecord[]>;
  create(input: unknown): Promise<NoteRecord>;
  update(id: string, userId: string, input: unknown): Promise<NoteRecord | null>;
  remove(id: string, userId: string): Promise<number>;
  createMany(userId: string, notes: unknown[], batchId?: string): Promise<number>;
};
const noteService = require('../../dist/services/noteService') as {
  getById(id: string, userId: string): Promise<unknown>;
  create(userId: string, input: { title: string; content: string }): Promise<{ id: string; title: string }>;
  update(id: string, userId: string, input: { title: string; content: string }): Promise<{ id: string; title: string }>;
  remove(id: string, userId: string): Promise<void>;
  list(userId: string): Promise<Array<{ id: string; title: string }>>;
  importMany(userId: string, notes: Array<{ title: string; content?: string }>): Promise<number>;
};

const doc = (overrides: Partial<NoteRecord> = {}): NoteRecord => ({
  _id: '507f1f77bcf86cd799439011',
  title: 'T',
  content: '<p>x</p>',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe('noteService', () => {
  afterEach(() => sinon.restore());

  it('getById throws 404 when not found', async () => {
    sinon.stub(noteRepository, 'findById').resolves(null);
    const error = await catchError(() => noteService.getById('5', 'u1'));
    expect((error as Error & { statusCode: number }).statusCode).to.equal(404);
  });

  it('create strips script tags', async () => {
    const create = sinon.stub(noteRepository, 'create').resolves(doc());
    await noteService.create('u1', { title: 'T', content: '<p>Hi</p><script>alert(1)</script>' });
    const saved = create.firstCall.args[0] as { content: string; userId: string };
    expect(saved.content).to.include('<p>Hi</p>');
    expect(saved.content).to.not.include('<script');
  });

  it('update throws 404 when missing', async () => {
    sinon.stub(noteRepository, 'update').resolves(null);
    const error = await catchError(() =>
      noteService.update('5', 'u2', { title: 'T', content: '' }),
    );
    expect((error as Error & { statusCode: number }).statusCode).to.equal(404);
  });

  it('update returns a DTO', async () => {
    sinon.stub(noteRepository, 'update').resolves(doc({ title: 'New', version: 1 }));
    const note = await noteService.update('5', 'u1', { title: 'New', content: '', version: 0 });
    expect(note.title).to.equal('New');
    expect(note.version).to.equal(1);
  });

  it('update throws 409 when version is stale for an existing note', async () => {
    sinon.stub(noteRepository, 'update').resolves(null);
    sinon.stub(noteRepository, 'findById').resolves(doc({ version: 2 }));
    const error = await catchError(() =>
      noteService.update('5', 'u1', { title: 'New', content: '', version: 1 }),
    );
    expect((error as Error & { statusCode: number }).statusCode).to.equal(409);
  });

  it('remove throws 404 when nothing was deleted', async () => {
    sinon.stub(noteRepository, 'remove').resolves(0);
    const error = await catchError(() => noteService.remove('5', 'u1'));
    expect((error as Error & { statusCode: number }).statusCode).to.equal(404);
  });

  it('list maps documents to DTOs', async () => {
    sinon.stub(noteRepository, 'findAllByUser').resolves([doc()]);
    const notes = await noteService.list('u1');
    expect(notes[0]).to.have.keys(['id', 'title', 'content', 'version', 'createdAt', 'updatedAt']);
  });

  it('importMany sanitizes every note', async () => {
    const createMany = sinon.stub(noteRepository, 'createMany').resolves(2);
    const count = await noteService.importMany('u1', [
      { title: 'A', content: '<p>ok</p>' },
      { title: 'B', content: '<script>x</script>b' },
    ]);
    expect(count).to.equal(2);
    const saved = createMany.firstCall.args[1] as Array<{ content: string }>;
    expect(saved[1]?.content).to.not.include('<script');
  });
});
