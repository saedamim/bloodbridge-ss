import { Router } from "express";
import { readFileSync } from "node:fs";

// Source: https://github.com/nuhil/bangladesh-geocode
const load = (file) =>
  JSON.parse(readFileSync(new URL(`../../data/${file}`, import.meta.url), "utf8"));
const districts = load("districts.json");
const upazilas = load("upazilas.json");

const router = Router();

// GET /locations/districts
router.get("/districts", (req, res) => res.json(districts));

// GET /locations/upazilas?districtId=1  (omit districtId for all)
router.get("/upazilas", (req, res) => {
  const { districtId } = req.query;
  res.json(districtId ? upazilas.filter((u) => u.district_id === String(districtId)) : upazilas);
});

export default router;
