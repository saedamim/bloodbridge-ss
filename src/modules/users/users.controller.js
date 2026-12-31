import { ObjectId } from "mongodb";
import { collection } from "../../config/db.js";
import { HttpError } from "../../utils/httpError.js";

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const ASSIGNABLE_ROLES = ["donor", "volunteer", "admin"];
const STATUSES = ["active", "blocked"];

// Accounts are created by Better Auth in the Next.js client, in the "user" collection
const users = () => collection("user");

const parseId = (id) => {
  if (!ObjectId.isValid(id)) throw new HttpError(400, "Invalid user id");
  return new ObjectId(id);
};

const requireText = (value, field) => {
  if (typeof value !== "string" || !value.trim()) throw new HttpError(400, `${field} is required`);
  return value.trim();
};

const validateBloodGroup = (value) => {
  if (!BLOOD_GROUPS.includes(value)) throw new HttpError(400, "Invalid blood group");
  return value;
};

// GET /users/me
export const getMe = (req, res) => res.json(req.user);

// PATCH /users/me - email, role and status cannot be changed here
export const updateMe = async (req, res, next) => {
  try {
    const { name, image, bloodGroup, district, upazila } = req.body;
    const update = {};
    if (name !== undefined) update.name = requireText(name, "name");
    if (image !== undefined) update.image = String(image).trim();
    if (bloodGroup !== undefined) update.bloodGroup = validateBloodGroup(bloodGroup);
    if (district !== undefined) update.district = requireText(district, "district");
    if (upazila !== undefined) update.upazila = requireText(upazila, "upazila");
    if (!Object.keys(update).length) throw new HttpError(400, "Nothing to update");

    update.updatedAt = new Date();
    await users().updateOne({ _id: req.user._id }, { $set: update });
    res.json(await users().findOne({ _id: req.user._id }));
  } catch (err) {
    next(err);
  }
};

// GET /users?status=active|blocked&page=1&limit=10 (admin)
export const getAllUsers = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 100);
    const filter = {};
    if (req.query.status) {
      if (!STATUSES.includes(req.query.status)) throw new HttpError(400, "Invalid status");
      filter.status = req.query.status;
    }

    const [data, total] = await Promise.all([
      users()
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      users().countDocuments(filter),
    ]);
    res.json({ data, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    next(err);
  }
};

const updateField = (field, allowed, label) => async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const value = req.body[field];
    if (!allowed.includes(value)) throw new HttpError(400, `Invalid ${label}`);
    if (id.equals(req.user._id)) throw new HttpError(400, `You cannot change your own ${label}`);

    const result = await users().findOneAndUpdate(
      { _id: id },
      { $set: { [field]: value, updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!result) throw new HttpError(404, "User not found");
    res.json(result);
  } catch (err) {
    next(err);
  }
};

// PATCH /users/:id/status  { status: "active" | "blocked" } (admin)
export const updateUserStatus = updateField("status", STATUSES, "status");

// PATCH /users/:id/role  { role: "donor" | "volunteer" | "admin" } (admin)
export const updateUserRole = updateField("role", ASSIGNABLE_ROLES, "role");
