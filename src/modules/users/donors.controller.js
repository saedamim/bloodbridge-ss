import { collection } from "../../config/db.js";
import { HttpError } from "../../utils/httpError.js";
import { BLOOD_GROUPS } from "./users.controller.js";

// GET /donors/search?bloodGroup=A+&district=Dhaka&upazila=Savar&page=&limit=
// Public. Only active users are listed, and only safe fields are returned.
export const searchDonors = async (req, res, next) => {
  try {
    const { bloodGroup, district, upazila } = req.query;
    const filter = { status: "active" };

    if (bloodGroup) {
      if (!BLOOD_GROUPS.includes(bloodGroup)) throw new HttpError(400, "Invalid blood group");
      filter.bloodGroup = bloodGroup;
    }
    if (district) filter.district = String(district);
    if (upazila) filter.upazila = String(upazila);

    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 12, 1), 100);
    const users = collection("users");

    const [data, total] = await Promise.all([
      users
        .find(filter, {
          projection: { name: 1, email: 1, avatar: 1, bloodGroup: 1, district: 1, upazila: 1 },
        })
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      users.countDocuments(filter),
    ]);
    res.json({ data, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    next(err);
  }
};
