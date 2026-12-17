import { expect } from 'chai';
import sinon from 'sinon';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const app = require('../../dist/app').default as import('express').Express;
const noteService = require('../../dist/services/noteService') as {
  list(userId: string, search?: string): Promise<unknown>;
  create(userId: string, input: unknown): Promise<unknown>;
  getById(id: string, userId: string): Promise<unknown>;
  update(id: string, userId: string, input: unknown): Promise<unknown>;
};
const AppError = require('../../dist/utils/AppError').default as new (
  message: string,
  statusCode: number,
) => Error & { statusCode: number };
const authService = require('../../dist/services/authService') as {
  register(input: unknown): Promise<void>;
  login(input: unknown): Promise<unknown>;
};

const USER_ID = '507f1f77bcf86cd799439011';
const NOTE_ID = '607f1f77bcf86cd799439022';
const token = () => jwt.sign({ sub: USER_ID }, process.env.JWT_SECRET as string);
const auth = () => ({ Authorization: `Bearer ${token()}` });

describe('HTTP routes', () => {
  afterEach(() => sinon.restore());

  it('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.body.status).to.equal('ok');
  });

  it('GET /api/notes without a token returns 401', async () => {
    await request(app).get('/api/notes').expect(401);
  });

  it('GET /api/notes with a token returns the list', async () => {
    sinon.stub(noteService, 'list').resolves([{ id: 1, title: 'T' }]);
    const res = await request(app).get('/api/notes').set(auth()).expect(200);
    expect(res.body.notes).to.have.length(1);
  });

  it('POST /api/notes rejects an empty title', async () => {
    await request(app).post('/api/notes').set(auth()).send({ title: '', content: '' }).expect(400);
  });

  it('POST /api/notes creates a note', async () => {
    sinon.stub(noteService, 'create').resolves({ id: 9, title: 'New' });
    const res = await request(app)
      .post('/api/notes')
      .set(auth())
      .send({ title: 'New', content: '<p>x</p>' })
      .expect(201);
    expect(res.body.note.id).to.equal(9);
  });

  it('GET /api/notes/:id calls the service with the owner', async () => {
    const getById = sinon.stub(noteService, 'getById').resolves({ id: NOTE_ID, title: 'T' });
    await request(app).get(`/api/notes/${NOTE_ID}`).set(auth()).expect(200);
    expect(getById.calledWith(NOTE_ID, USER_ID)).to.equal(true);
  });

  it('GET /api/notes/abc returns 400', async () => {
    await request(app).get('/api/notes/abc').set(auth()).expect(400);
  });

  it('PUT /api/notes/:id requires version', async () => {
    await request(app)
      .put(`/api/notes/${NOTE_ID}`)
      .set(auth())
      .send({ title: 'Updated', content: '<p>x</p>' })
      .expect(400);
  });

  it('PUT /api/notes/:id forwards version and returns 409 on conflict', async () => {
    const update = sinon
      .stub(noteService, 'update')
      .onFirstCall()
      .resolves({ id: NOTE_ID, title: 'Updated', version: 2 })
      .onSecondCall()
      .rejects(new AppError('Conflict', 409));

    const ok = await request(app)
      .put(`/api/notes/${NOTE_ID}`)
      .set(auth())
      .send({ title: 'Updated', content: '<p>x</p>', version: 1 })
      .expect(200);
    expect(ok.body.note.version).to.equal(2);
    expect(update.firstCall.args[2]).to.deep.equal({
      title: 'Updated',
      content: '<p>x</p>',
      version: 1,
    });

    await request(app)
      .put(`/api/notes/${NOTE_ID}`)
      .set(auth())
      .send({ title: 'Stale', content: '<p>y</p>', version: 1 })
      .expect(409);
  });

  it('ignores a non-string search query', async () => {
    const list = sinon.stub(noteService, 'list').resolves([]);
    await request(app).get('/api/notes?q[$ne]=x').set(auth()).expect(200);
    expect(list.firstCall.args[1]).to.equal(undefined);
  });

  it('POST /api/auth/register validates input', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'short' })
      .expect(400);
    expect(res.body.message).to.include('email');
  });

  it('POST /api/auth/register succeeds with valid input', async () => {
    sinon.stub(authService, 'register').resolves();
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'a@a.com', password: 'password123' })
      .expect(202);
    expect(res.body.status).to.equal('success');
  });

  it('rejects an object in the login email field', async () => {
    const login = sinon.stub(authService, 'login');
    await request(app)
      .post('/api/auth/login')
      .send({ email: { $ne: null }, password: 'whatever' })
      .expect(400);
    expect(login.called).to.equal(false);
  });

  it('unknown routes return JSON 404', async () => {
    const res = await request(app).get('/api/nope').expect(404);
    expect(res.body.status).to.equal('error');
  });
});
