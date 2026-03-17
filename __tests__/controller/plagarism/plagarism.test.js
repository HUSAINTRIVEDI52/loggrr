import { plagarism } from '../../../controller/plagarism.controller.js';
import db from '../../../models/index.js'; // Adjust the import path as necessary
import { expect, jest, test, describe, beforeAll, afterAll } from '@jest/globals';
import axios from 'axios';

// Utility function to mock Express response
const mockResponse = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe('plagarism controller', () => {
  beforeAll(() => {
    // Mock db methods
    db.blog.findAll = jest.fn();
    db.blog.findOne = jest.fn();
    // Mock axios
    axios.post = jest.fn();
  });

  // Restore original db and axios methods after all tests
  afterAll(() => {
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    // Reset mocks before each test
    jest.clearAllMocks();
  });

  test('should return 400 and error message if blog not found', async () => {
    const req = { body: { content: 'Test content' }, query: { blogId: '1' } };
    const res = mockResponse();
    db.blog.findOne.mockResolvedValue(null);

    await plagarism(req, res);

    expect(db.blog.findOne).toHaveBeenCalledWith({ where: { id: '1' } });
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Blog not found' });
  });

  test('should return 400 and error message if plagarisedCount limit reached', async () => {
    const req = { body: { content: 'Test content' }, query: { blogId: '2' } };
    const res = mockResponse();
    db.blog.findOne.mockResolvedValue({ plagarisedCount: 2 });

    await plagarism(req, res);

    expect(db.blog.findOne).toHaveBeenCalledWith({ where: { id: '2' } });
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'limit reached' });
  });

  test('should return 200 and plagarism details if check is successful', async () => {
    const req = { body: { content: 'Test content' }, query: { blogId: '3' } };
    const res = mockResponse();
    db.blog.findOne.mockResolvedValue({ plagarisedCount: 1, save: jest.fn() });
    axios.post.mockResolvedValue({
      data: {
        allwordsmatched: 10,
        allpercentmatched: 50,
        alltextmatched: 'Test match',
        allviewurl: 'http://example.com'
      }
    });

    await plagarism(req, res);

    expect(db.blog.findOne).toHaveBeenCalledWith({ where: { id: '3' } });
    expect(axios.post).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      details: {
        allwordsmatched: 10,
        allpercentmatched: 50,
        alltextmatched: 'Test match',
        allviewurl: 'http://example.com'
      }
    });
  });

  test('should return 400 and error message if there is an error checking plagarism', async () => {
    const req = { body: { content: 'Test content' }, query: { blogId: '4' } };
    const res = mockResponse();
    db.blog.findOne.mockRejectedValue(new Error('Error checking plagarism'));

    await plagarism(req, res);

    expect(db.blog.findOne).toHaveBeenCalledWith({ where: { id: '4' } });
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Error checking plagarism'
    });
  });
});
