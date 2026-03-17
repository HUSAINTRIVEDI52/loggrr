import {
  getBlogs,
  getBlog,
  editBlog,
  deleteBlog,
} from "../../../controller/blog.controller.js";
import {
  expect,
  jest,
  test,
  describe,
  beforeAll,
  afterAll,
} from "@jest/globals";
import db from "../../../models/index.js";

// Utility function to mock response object
const mockResponse = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};
// Mock db methods before all tests
beforeAll(() => {
  db.blog.findAll = jest.fn();
  db.blog.findOne = jest.fn();
});

// Restore original db methods after all tests
afterAll(() => {
  jest.restoreAllMocks();
});

//-----------test case for getting all blogs
describe("getBlogs", () => {
  test("should return 200 and a list of blogs for a given user ID", async () => {
    const req = { query: { id: "1" } };
    const res = mockResponse();
    const blogs = [
      { title: "Blog 1", content: "Content 1" },
      { title: "Blog 2", content: "Content 2" },
    ];

    db.blog.findAll.mockResolvedValue(blogs);

    await getBlogs(req, res);

    expect(db.blog.findAll).toHaveBeenCalledWith({ where: { userId: "1" } });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(blogs);
  });

  test("should return 500 if there is an error fetching blogs", async () => {
    const req = { query: { id: "1" } };
    const res = mockResponse();

    db.blog.findAll.mockRejectedValue(new Error("Internal Server Error"));

    await getBlogs(req, res);

    expect(db.blog.findAll).toHaveBeenCalledWith({ where: { userId: "1" } });
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "Internal Server Error" });
  });
});

//-----------test case for getting a single blog
describe("getBlog", () => {
  test("should return 200 and the blog if found", async () => {
    const req = { query: { blogId: "1" } };
    const res = mockResponse();
    const blog = {
      id: "1",
      title: "Test Blog",
      content: "This is a test blog.",
    };

    db.blog.findOne.mockResolvedValue(blog);

    await getBlog(req, res);

    expect(db.blog.findOne).toHaveBeenCalledWith({ where: { id: "1" } });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(blog);
  });

  test("should return 404 if the blog is not found", async () => {
    const req = { query: { blogId: "2" } };
    const res = mockResponse();

    db.blog.findOne.mockResolvedValue(null);

    await getBlog(req, res);

    expect(db.blog.findOne).toHaveBeenCalledWith({ where: { id: "2" } });
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: "Blog not found" });
  });

  test("should return 500 if there is an internal server error", async () => {
    const req = { query: { blogId: "3" } };
    const res = mockResponse();

    db.blog.findOne.mockRejectedValue(new Error("Internal Server Error"));

    await getBlog(req, res);

    expect(db.blog.findOne).toHaveBeenCalledWith({ where: { id: "3" } });
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "Internal Server Error" });
  });
});

//-----------test case for editing a blog
describe("editBlog", () => {
  test("should return 200 and a success message when the blog is updated successfully", async () => {
    const req = {
      body: { content: "Updated content" },
      params: { id: "1" },
    };
    const res = mockResponse();
    const blog = {
      id: "1",
      content: "Original content",
      save: jest.fn().mockResolvedValue(true),
    };

    db.blog.findByPk = jest.fn().mockResolvedValue(blog);

    await editBlog(req, res);

    expect(db.blog.findByPk).toHaveBeenCalledWith("1");
    expect(blog.content).toBe("Updated content");
    expect(blog.save).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      message: "Blog updated successfully",
    });
  });

  test("should return 404 if the blog is not found", async () => {
    const req = {
      body: { content: "Updated content" },
      params: { id: "2" },
    };
    const res = mockResponse();

    db.blog.findByPk = jest.fn().mockResolvedValue(null);

    await editBlog(req, res);

    expect(db.blog.findByPk).toHaveBeenCalledWith("2");
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: "Blog not found" });
  });

  test("should return 400 and an error message if there is an error updating the blog", async () => {
    const req = {
      body: { content: "Updated content" },
      params: { id: "3" },
    };
    const res = mockResponse();
    const error = new Error("Error updating blog");

    db.blog.findByPk = jest.fn().mockRejectedValue(error);

    await editBlog(req, res);

    expect(db.blog.findByPk).toHaveBeenCalledWith("3");
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: "Error updating blog" });
  });
});

//-----------test case for deleting a blog
describe("deleteBlog", () => {
  test("should return 200 and a success message when the blog is deleted successfully", async () => {
    const req = { query: { id: "1" } };
    const res = mockResponse();
    const blog = {
      destroy: jest.fn().mockResolvedValue(true),
    };

    db.blog.findByPk.mockResolvedValue(blog);

    await deleteBlog(req, res);

    expect(db.blog.findByPk).toHaveBeenCalledWith("1");
    expect(blog.destroy).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      message: "Blog deleted successfully",
    });
  });

  test("should return 404 if the blog is not found", async () => {
    const req = { query: { id: "2" } };
    const res = mockResponse();

    db.blog.findByPk.mockResolvedValue(null);

    await deleteBlog(req, res);

    expect(db.blog.findByPk).toHaveBeenCalledWith("2");
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: "Blog not found" });
  });

  test("should return 400 and an error message if there is an error deleting the blog", async () => {
    const req = { query: { id: "3" } };
    const res = mockResponse();
    const error = new Error("Error deleting blog");

    db.blog.findByPk.mockRejectedValue(error);

    await deleteBlog(req, res);

    expect(db.blog.findByPk).toHaveBeenCalledWith("3");
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: "Error deleting blog" });
  });
});
