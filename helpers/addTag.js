import { getAllTags } from '../controller/campaign.controller.js';

export const addTags = async (req, res) => {
  try {
    await getAllTags();
  } catch (err) {
    console.log(err);
  }
};

addTags();
