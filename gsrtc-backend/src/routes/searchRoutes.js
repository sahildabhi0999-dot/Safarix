import express from 'express';
import { searchBuses } from '../controllers/busController.js';
import { getSearchMeta } from '../controllers/metaController.js';

const router = express.Router();

// Passenger Bus Search
router.get('/buses', searchBuses);
// Cities and popular routes for the passenger site, read from the database.
router.get('/meta', getSearchMeta);

export default router;
