import { ObjectId } from "mongodb";
import { collection } from "../../config/db.js";
import { HttpError } from "../../utils/httpError.js";
import { ROLES } from "../../middlewares/auth.js";
import { BLOOD_GROUPS } from "../users/users.controller.js";

const requests = () => collection("donationRequests");
const STATUSES = ["pending", "inprogress", "done", "canceled"];
const TEXT_FIELDS = [
  "recipientName",
  "recipientDistrict",
  "recipientUpazila",
  "hospitalName",
  "fullAddress",
  "donationDate",
  "donationTime",
  "requestMessage",
];

const parseId = (id) => {
  if (!ObjectId.isValid(id)) throw new HttpError(400, "Invalid request id");
  return new ObjectId(id);
};

const getPagination = (query) => {
  const page = Math.max(parseInt(query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit) || 10, 1), 100);
  return { page, limit, skip: (page - 1) * limit };
};

const paginated = async (filter, query) => {
  const { page, limit, skip } = getPagination(query);
  const [data, total] = await Promise.all([
    requests().find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    requests().countDocuments(filter),
  ]);
  return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
};

const statusFilter = (query) => {
  if (!query.status) return {};
  if (!STATUSES.includes(query.status)) throw new HttpError(400, "Invalid status");
  return { status: query.status };
};

// Reads + validates the editable fields from a request body.
const pickFields = (body, partial = false) => {
  const out = {};
  for (const field of TEXT_FIELDS) {
    if (body[field] === undefined && partial) continue;
    if (typeof body[field] !== "string" || !body[field].trim()) {
      throw new HttpError(400, `${field} is required`);
    }
    out[field] = body[field].trim();
  }
  if (body.bloodGroup !== undefined || !partial) {
    if (!BLOOD_GROUPS.includes(body.bloodGroup)) throw new HttpError(400, "Invalid blood group");
    out.bloodGroup = body.bloodGroup;
  }
  return out;
};

const isStaff = (user) => user.role === ROLES.ADMIN || user.role === ROLES.VOLUNTEER;
const isOwnerOrAdmin = (user, request) =>
  user.role === ROLES.ADMIN || request.requesterEmail === user.email;

const findRequest = async (id) => {
  const request = await requests().findOne({ _id: parseId(id) });
  if (!request) throw new HttpError(404, "Donation request not found");
  return request;
};

// POST /donation-requests
export const createRequest = async (req, res, next) => {
  try {
    const doc = {
      requesterName: req.user.name,
      requesterEmail: req.user.email,
      ...pickFields(req.body),
      status: "pending",
      donor: null,
      createdAt: new Date(),
    };
    const { insertedId } = await requests().insertOne(doc);
    res.status(201).json({ _id: insertedId, ...doc });
  } catch (err) {
    next(err);
  }
};

// GET /donation-requests/public - pending requests only, no login needed
export const getPublicRequests = async (req, res, next) => {
  try {
    res.json(await paginated({ status: "pending" }, req.query));
  } catch (err) {
    next(err);
  }
};

// GET /donation-requests/my?status=&page=&limit=
export const getMyRequests = async (req, res, next) => {
  try {
    const filter = { requesterEmail: req.user.email, ...statusFilter(req.query) };
    res.json(await paginated(filter, req.query));
  } catch (err) {
    next(err);
  }
};

// GET /donation-requests/my/recent - latest 3 of the logged-in user
export const getMyRecentRequests = async (req, res, next) => {
  try {
    res.json(
      await requests()
        .find({ requesterEmail: req.user.email })
        .sort({ createdAt: -1 })
        .limit(3)
        .toArray()
    );
  } catch (err) {
    next(err);
  }
};

// GET /donation-requests - admin & volunteer: every request
export const getAllRequests = async (req, res, next) => {
  try {
    res.json(await paginated(statusFilter(req.query), req.query));
  } catch (err) {
    next(err);
  }
};

// GET /donation-requests/:id
export const getRequestById = async (req, res, next) => {
  try {
    res.json(await findRequest(req.params.id));
  } catch (err) {
    next(err);
  }
};

// PATCH /donation-requests/:id - owner or admin edits the request details
export const updateRequest = async (req, res, next) => {
  try {
    const request = await findRequest(req.params.id);
    if (!isOwnerOrAdmin(req.user, request)) throw new HttpError(403, "Forbidden");

    const update = pickFields(req.body, true);
    if (!Object.keys(update).length) throw new HttpError(400, "Nothing to update");
    update.updatedAt = new Date();

    await requests().updateOne({ _id: request._id }, { $set: update });
    res.json(await requests().findOne({ _id: request._id }));
  } catch (err) {
    next(err);
  }
};

// DELETE /donation-requests/:id - owner or admin
export const deleteRequest = async (req, res, next) => {
  try {
    const request = await findRequest(req.params.id);
    if (!isOwnerOrAdmin(req.user, request)) throw new HttpError(403, "Forbidden");
    await requests().deleteOne({ _id: request._id });
    res.json({ message: "Donation request deleted" });
  } catch (err) {
    next(err);
  }
};

// PATCH /donation-requests/:id/donate - logged-in user confirms donation (pending -> inprogress)
export const donateToRequest = async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    // Atomic: only one donor can claim a pending request
    const result = await requests().findOneAndUpdate(
      { _id: id, status: "pending" },
      {
        $set: {
          status: "inprogress",
          donor: { name: req.user.name, email: req.user.email },
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    );
    if (!result) {
      await findRequest(req.params.id); // 404 if it does not exist
      throw new HttpError(409, "This request is no longer pending");
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
};

// PATCH /donation-requests/:id/status { status: "done" | "canceled" }
// Allowed: inprogress -> done/canceled, by the owner, admin or volunteer
export const updateRequestStatus = async (req, res, next) => {
  try {
    const request = await findRequest(req.params.id);
    if (!isStaff(req.user) && request.requesterEmail !== req.user.email) {
      throw new HttpError(403, "Forbidden");
    }
    const { status } = req.body;
    if (!["done", "canceled"].includes(status)) throw new HttpError(400, "Invalid status");
    if (request.status !== "inprogress") {
      throw new HttpError(409, "Only an inprogress request can be marked done or canceled");
    }

    await requests().updateOne(
      { _id: request._id },
      { $set: { status, updatedAt: new Date() } }
    );
    res.json({ ...request, status });
  } catch (err) {
    next(err);
  }
};
