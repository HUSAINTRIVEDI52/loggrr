import { jest, test, describe, beforeEach, afterEach } from '@jest/globals';
import {
  storeBrandVoice,
  getBrandVoice,
  deleteBrandVoice,
  updateBrandVoice,
  analyzeBrandVoice
} from '../controller/brandVoice.controller.js';
import db from '../models/index.js';
import { chromium } from 'playwright';
import fs from 'fs/promises';

describe('BrandVoiceController', () => {
  let mockReq, mockRes;

  beforeEach(() => {
    mockReq = {
      body: {
        userId: 'user123',
        name: 'BrandVoiceName',
        inputType: 'webUrl',
        baseurl: 'https://example.com',
        content: 'Sample brand voice content',
        path: '/path/to/file'
      },
      files: {
        file: [{ path: '/path/to/file', mimetype: 'text/plain' }]
      }
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };

    jest.clearAllMocks();

    // Mocking database functions
    db.brand_voice.create = jest.fn();
    db.brand_voice.findAll = jest.fn();
    db.brand_voice.destroy = jest.fn();
    db.brand_voice.update = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('storeBrandVoice', () => {
    beforeEach(() => {
      db.brand_voice.create.mockResolvedValue({ id: 'brandVoice123' });
    });

    it('should store brand voice successfully when scraping succeeds', async () => {
      // Mock the request with appropriate data
      const mockReq = {
        body: {
          name: 'BrandName',
          userId: 'user123',
          inputType: 'webUrl',
          baseurl: 'https://medium.com/@mithshah17/databricks-from-data-to-decisions-3c8e7e8f2f2a',
          content: 'brandURL'
        }
      };

      // Mock the response object
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis()
      };

      // Mock the DB create function
      db.brand_voice.create = jest.fn().mockResolvedValue({});

      // Call the function
      await storeBrandVoice(mockReq, mockRes);

      // Assert the expected response
      // expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({ message: 'Brand voice added successfully' });
    });

    test('should return 500 when scraping fails', async () => {
      chromium.launch = jest.fn().mockRejectedValue(new Error('Scraping error'));

      await storeBrandVoice(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({ message: 'An error occurred while storing brand voice' });
      expect(db.brand_voice.create).not.toHaveBeenCalled();
    });
  });

  describe('getBrandVoice', () => {
    beforeEach(() => {
      mockReq.query = { userId: 'user123' };
    });

    test('should retrieve brand voices successfully', async () => {
      db.brand_voice.findAll.mockResolvedValue([{ id: 'brandVoice1', name: 'Voice1' }]);

      await getBrandVoice(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith([{ id: 'brandVoice1', name: 'Voice1' }]);
      expect(db.brand_voice.findAll).toHaveBeenCalledWith({ where: { userId: 'user123' } });
    });

    test('should return 500 when retrieval fails', async () => {
      db.brand_voice.findAll.mockRejectedValue(new Error('Database error'));

      await getBrandVoice(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: 'An error occurred while fetching brand voices'
      });
    });
  });

  describe('deleteBrandVoice', () => {
    beforeEach(() => {
      mockReq.query = { id: 1 };
    });

    test('should return 404 if no record is found to delete', async () => {
      db.brand_voice.destroy.mockResolvedValue(0);

      await deleteBrandVoice(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({ message: 'Entity not found' });
    });

    test('should return 200 if deletion succeeds', async () => {
      db.brand_voice.destroy.mockResolvedValue(1);

      await deleteBrandVoice(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({ message: 'Entity deleted successfully' });
    });

    test('should return 500 if deletion fails', async () => {
      db.brand_voice.destroy.mockRejectedValue(new Error('Database error'));

      await deleteBrandVoice(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({ message: 'An error occurred while deleting the entity' });
    });
  });

  describe('updateBrandVoice', () => {
    beforeEach(() => {
      mockReq.body = {
        inputType: 'webUrl',
        userId: 'user123',
        name: 'UpdatedName',
        path: '/updated/path',
        baseurl: 'https://updated-url.com',
        content: 'Updated content',
        id: 123
      };
    });

    test('should update brand voice successfully', async () => {
      db.brand_voice.update.mockResolvedValue([1]);

      await updateBrandVoice(mockReq, mockRes);

      expect(db.brand_voice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user123',
          name: 'UpdatedName',
          voiceContentFilePath: '/updated/path',
          voiceContentUrl: 'https://updated-url.com',
          voiceType: 'URL',
          voiceContentText: 'Updated content'
        }),
        { where: { id: 123 } }
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({ message: 'Brand voice updated successfully' });
    });

    test('should return 500 when update fails', async () => {
      db.brand_voice.update.mockRejectedValue(new Error('Database error'));

      await updateBrandVoice(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({ message: 'An error occurred while updating the brand voice' });
    });
  });

  describe('analyzeBrandVoice', () => {
    beforeEach(() => {
      mockReq.body = {
        inputType: 'sampleText',
        content: 'Sample analysis content'
      };
    });

    test('should analyze and return brand voice content', async () => {
      await analyzeBrandVoice(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: 'Brand voice added successfully',
        analyzedVoice: 'Sample analysis content'
      });
    });

    test('should return 400 if input type is invalid', async () => {
      mockReq.body.inputType = 'invalidType';

      await analyzeBrandVoice(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({ message: 'Invalid input type' });
    });
  });
});
