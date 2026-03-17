import db from '../models/index.js';

export const getStyleGuide = async (req, res) => {
  try {
    let result = await db.style_guide.findAll({ where: { userId: req.query.userId } });
    return res.status(200).json(result);
  } catch (err) {
    console.log(err);
  }
};
export const storeStyleGuide = async (req, res) => {
  try {
    let result = await db.style_guide.create({
      userId: req.query.userId,
      name: req.body.name,
      styleGuide: req.body.content
    });
    return res.status(200).json({ message: 'Brand voice added successfully' });
  } catch (err) {
    console.log(err);
  }
};
export const deleteStyleGuide = async (req, res) => {
  try {
    const deletedCount = await db.style_guide.destroy({
      where: { id: req.query.id }
    });

    if (deletedCount === 0) {
      return res.status(404).json({ message: 'Entity not found' });
    }

    return res.status(200).json({ message: 'Entity deleted successfully' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'An error occurred while deleting the entity' });
  }
};
export const updateStyleGuide = async (req, res) => {
  try {
    let result = await db.style_guide.update(
      {
        userId: req.query.userId,
        name: req.body.name,
        styleGuide: req.body.content
      },
      { where: { id: req.body.id } }
    );
    return res.status(200).json({ message: 'Brand voice added successfully' });
  } catch (err) {
    console.log(err);
  }
};
