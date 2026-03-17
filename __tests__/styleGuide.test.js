import { jest, describe, test, beforeEach, afterEach } from '@jest/globals';
import {
  getStyleGuide,
  storeStyleGuide,
  deleteStyleGuide,
  updateStyleGuide
} from '../controller/styleGuide.controller.js';
import db from '../models/index.js';

describe('Style Guide API Tests', () => {
  let mockReq, mockRes;

  beforeEach(() => {
    mockReq = {};
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };

    db.style_guide = {
      findAll: jest.fn(),
      create: jest.fn(),
      destroy: jest.fn(),
      update: jest.fn()
    }; // Mock all database methods
  });

  afterEach(() => {
    jest.restoreAllMocks(); // Reset all mocks
  });

  // Test cases for getStyleGuide
  describe('getStyleGuide', () => {
    test('should fetch style guides successfully', async () => {
      mockReq.query = { userId: 'user123' };
      const mockData = [{ id: 1, name: 'Style Guide 1', styleGuide: 'Content' }];
      db.style_guide.findAll.mockResolvedValue(mockData);

      await getStyleGuide(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(mockData);
      expect(db.style_guide.findAll).toHaveBeenCalledWith({
        where: { userId: 'user123' }
      });
    });

    test('should handle errors gracefully', async () => {
      mockReq.query = { userId: 'user123' };
      db.style_guide.findAll.mockRejectedValueOnce(new Error('Database error'));

      await getStyleGuide(mockReq, mockRes);

      expect(mockRes.status).not.toHaveBeenCalled();
    });
  });

  // Test cases for storeStyleGuide
  describe('storeStyleGuide', () => {
    test('should store style guide successfully', async () => {
      mockReq.query = { userId: 'user123' };
      mockReq.body = { name: 'Sample Style', content: 'Style content here' };
      db.style_guide.create.mockResolvedValue({ id: 1 });

      await storeStyleGuide(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: 'Brand voice added successfully'
      });
      expect(db.style_guide.create).toHaveBeenCalledWith({
        userId: 'user123',
        name: 'Sample Style',
        styleGuide: 'Style content here'
      });
    });

    test('should handle errors gracefully', async () => {
      mockReq.query = { userId: 'user123' };
      mockReq.body = { name: 'Sample Style', content: 'Style content here' };
      db.style_guide.create.mockRejectedValueOnce(new Error('Database error'));

      await storeStyleGuide(mockReq, mockRes);

      expect(mockRes.status).not.toHaveBeenCalled();
    });
  });

  // Test cases for deleteStyleGuide
  describe('deleteStyleGuide', () => {
    test('should delete style guide successfully', async () => {
      mockReq.query = { id: '1' };
      db.style_guide.destroy.mockResolvedValue(1); // One row affected

      await deleteStyleGuide(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: 'Entity deleted successfully'
      });
      expect(db.style_guide.destroy).toHaveBeenCalledWith({
        where: { id: '1' }
      });
    });

    test('should return 404 if no entity was found', async () => {
      mockReq.query = { id: '1' };
      db.style_guide.destroy.mockResolvedValue(0); // No rows affected

      await deleteStyleGuide(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: 'Entity not found'
      });
    });

    test('should handle errors gracefully', async () => {
      mockReq.query = { id: '1' };
      db.style_guide.destroy.mockRejectedValueOnce(new Error('Database error'));

      await deleteStyleGuide(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: 'An error occurred while deleting the entity'
      });
    });
  });

  // Test cases for updateStyleGuide
  describe('updateStyleGuide', () => {
    test('should update style guide successfully', async () => {
      mockReq.query = { userId: 'user123' };
      mockReq.body = { id: '1', name: 'Updated Style', content: 'Updated content' };
      db.style_guide.update.mockResolvedValue([1]); // Rows affected

      await updateStyleGuide(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: 'Brand voice added successfully'
      });
      expect(db.style_guide.update).toHaveBeenCalledWith(
        {
          userId: 'user123',
          name: 'Updated Style',
          styleGuide: 'Updated content'
        },
        { where: { id: '1' } }
      );
    });

    test('should handle errors gracefully', async () => {
      mockReq.query = { userId: 'user123' };
      mockReq.body = { id: '1', name: 'Updated Style', content: 'Updated content' };
      db.style_guide.update.mockRejectedValueOnce(new Error('Database error'));

      await updateStyleGuide(mockReq, mockRes);

      expect(mockRes.status).not.toHaveBeenCalled();
    });
  });
});
