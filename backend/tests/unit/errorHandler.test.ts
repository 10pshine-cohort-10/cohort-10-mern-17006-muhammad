import { expect } from 'chai';
import sinon from 'sinon';
import mongoose from 'mongoose';

const errorHandler = require('../../dist/middleware/errorHandler').default as (
  error: unknown,
  req: unknown,
  res: unknown,
  next: () => void,
) => void;
const AppError = require('../../dist/utils/AppError').default as new (
  message: string,
  statusCode: number,
) => Error;

const mockRes = () => {
  const res = {
    status: sinon.stub(),
    json: sinon.stub(),
    headersSent: false,
  };
  res.status.returns(res);
  res.json.returns(res);
  return res;
};
const req = { originalUrl: '/x', method: 'GET' };

describe('errorHandler', () => {
  it('returns operational 4xx messages', () => {
    const res = mockRes();
    errorHandler(new AppError('Nope', 404), req, res, () => {});
    expect(res.status.calledWith(404)).to.equal(true);
  });

  it('maps Mongoose CastError to 400', () => {
    const res = mockRes();
    const error = Object.create(mongoose.Error.CastError.prototype) as Error;
    error.message = 'Cast failed';
    errorHandler(error, req, res, () => {});
    expect(res.status.calledWith(400)).to.equal(true);
  });

  it('maps duplicate key errors to 409', () => {
    const res = mockRes();
    errorHandler(Object.assign(new Error('E11000'), { code: 11000 }), req, res, () => {});
    expect(res.status.calledWith(409)).to.equal(true);
  });

  it('hides unexpected error details', () => {
    const res = mockRes();
    errorHandler(new Error('db password is hunter2'), req, res, () => {});
    expect(res.status.calledWith(500)).to.equal(true);
    expect(res.json.firstCall.args[0].message).to.equal('Internal server error');
  });
});
