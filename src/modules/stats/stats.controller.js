import { collection } from "../../config/db.js";
import { HttpError } from "../../utils/httpError.js";

const STATUSES = ["pending", "inprogress", "done", "canceled"];

// GET /stats - cards + status breakdown for the admin / volunteer dashboard
export const getStats = async (req, res, next) => {
  try {
    const [totalDonors, totalRequests, fundSum, byStatus] = await Promise.all([
      collection("users").countDocuments({ role: "donor" }),
      collection("donationRequests").countDocuments(),
      collection("funds")
        .aggregate([{ $group: { _id: null, total: { $sum: "$amount" } } }])
        .toArray(),
      collection("donationRequests")
        .aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
        .toArray(),
    ]);

    const requestsByStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    byStatus.forEach(({ _id, count }) => (requestsByStatus[_id] = count));

    res.json({
      totalDonors,
      totalRequests,
      totalFunding: fundSum[0]?.total || 0,
      requestsByStatus,
    });
  } catch (err) {
    next(err);
  }
};

// range -> bucket unit and how many buckets to return
const RANGES = {
  daily: { unit: "day", count: 14 },
  weekly: { unit: "week", count: 12 },
  monthly: { unit: "month", count: 12 },
};

// Start (UTC) of the bucket that contains `date`
const bucketStart = (date, unit) => {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  if (unit === "week") d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // Monday
  if (unit === "month") d.setUTCDate(1);
  return d;
};

const previousBucket = (date, unit) => {
  const d = new Date(date);
  if (unit === "day") d.setUTCDate(d.getUTCDate() - 1);
  if (unit === "week") d.setUTCDate(d.getUTCDate() - 7);
  if (unit === "month") d.setUTCMonth(d.getUTCMonth() - 1);
  return d;
};

// GET /stats/requests-chart?range=daily|weekly|monthly
// Returns [{ date: "YYYY-MM-DD", count }] with empty buckets filled with 0
export const getRequestsChart = async (req, res, next) => {
  try {
    const range = req.query.range || "daily";
    const config = RANGES[range];
    if (!config) throw new HttpError(400, "range must be daily, weekly or monthly");
    const { unit, count } = config;

    const starts = [bucketStart(new Date(), unit)];
    while (starts.length < count) starts.push(previousBucket(starts[starts.length - 1], unit));
    starts.reverse();

    const rows = await collection("donationRequests")
      .aggregate([
        { $match: { createdAt: { $gte: starts[0] } } },
        {
          $group: {
            _id: { $dateTrunc: { date: "$createdAt", unit, timezone: "UTC", startOfWeek: "monday" } },
            count: { $sum: 1 },
          },
        },
      ])
      .toArray();

    const counts = new Map(rows.map((r) => [r._id.toISOString().slice(0, 10), r.count]));
    res.json({
      range,
      data: starts.map((d) => {
        const date = d.toISOString().slice(0, 10);
        return { date, count: counts.get(date) || 0 };
      }),
    });
  } catch (err) {
    next(err);
  }
};
