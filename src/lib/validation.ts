import { z } from "zod";

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

const positiveAmountSchema = z.coerce
  .number()
  .finite("Amount must be a valid number")
  .positive("Amount must be greater than 0")
  .max(99_999_999.99, "Amount exceeds maximum allowed value")
  .refine((val) => Math.round(val * 100) / 100 === Number(val.toFixed(2)), {
    message: "Amount can have at most 2 decimal places",
  });

const nonNegativeAmountSchema = z.coerce
  .number()
  .finite("Amount must be a valid number")
  .min(0, "Amount cannot be negative")
  .max(99_999_999.99, "Amount exceeds maximum allowed value");

const signedAmountSchema = z.coerce
  .number()
  .finite("Amount must be a valid number")
  .min(-99_999_999.99, "Amount is below minimum allowed value")
  .max(99_999_999.99, "Amount exceeds maximum allowed value")
  .refine((val) => Math.round(val * 100) / 100 === Number(val.toFixed(2)), {
    message: "Amount can have at most 2 decimal places",
  });

export const paymentMethodEnum = z.enum([
  "CASH",
  "BKASH",
  "NAGAD",
  "ROCKET",
  "BANK",
  "OTHER",
]);

export const depositTypeEnum = z.enum(["DEPOSIT", "REFUND"]);

export const memberStatusEnum = z.enum(["ACTIVE", "INACTIVE"]);

export const otherTransactionTypeEnum = z.enum(["EXPENSE", "INCOME"]);

export const expenseCategoryEnum = z.enum([
  "GROCERY",
  "ELECTRICITY",
  "GAS",
  "INTERNET",
  "WATER",
  "CLEANING",
  "MAINTENANCE",
  "RENT",
  "OTHER_INCOME",
  "MISCELLANEOUS",
]);

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters long"),
});

export const memberCreateSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
  phone: z
    .string()
    .trim()
    .max(25, "Phone number is too long")
    .optional()
    .or(z.literal("")),
  joiningDate: dateStringSchema,
  status: memberStatusEnum.default("ACTIVE"),
  initialBalance: nonNegativeAmountSchema.default(0),
  previousMonthCarry: signedAmountSchema.default(0),
});

export const memberUpdateSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100).optional(),
  phone: z
    .string()
    .trim()
    .max(25, "Phone number is too long")
    .nullable()
    .optional()
    .or(z.literal("")),
  joiningDate: dateStringSchema.optional(),
  status: memberStatusEnum.optional(),
  initialBalance: nonNegativeAmountSchema.optional(),
  previousMonthCarry: signedAmountSchema.optional(),
});

export const memberBulkCarrySchema = z.object({
  entries: z
    .array(
      z.object({
        memberId: z.string().min(1),
        previousMonthCarry: signedAmountSchema,
      })
    )
    .min(1, "At least one member entry is required"),
});

export const memberBulkStatusSchema = z.object({
  memberIds: z
    .array(z.string().min(1))
    .min(1, "Select at least one member"),
  status: memberStatusEnum,
});

export const memberReorderSchema = z.object({
  orderedIds: z
    .array(z.string().min(1))
    .min(1, "At least one member ID is required")
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "Duplicate member IDs are not allowed",
    }),
});

export const dailyExpenseCreateSchema = z.object({
  memberId: z.string().min(1, "Member is required"),
  amount: positiveAmountSchema,
  date: dateStringSchema,
  note: z.string().trim().max(300).optional().or(z.literal("")),
  allowDuplicate: z.boolean().optional(),
});

export const dailyExpenseBatchSchema = z.object({
  date: dateStringSchema,
  mode: z.enum(["append", "replace_date"]).default("append"),
  allowDuplicate: z.boolean().default(false),
  entries: z
    .array(
      z.object({
        memberId: z.string().min(1),
        amount: positiveAmountSchema,
        note: z.string().trim().max(300).optional().or(z.literal("")),
      })
    )
    .min(1, "Enter at least one member expense amount greater than ৳0"),
});

export const dailyExpenseUpdateSchema = z.object({
  memberId: z.string().min(1).optional(),
  amount: positiveAmountSchema.optional(),
  date: dateStringSchema.optional(),
  note: z.string().trim().max(300).nullable().optional().or(z.literal("")),
});

export const depositCreateSchema = z.object({
  memberId: z.string().min(1, "Member is required"),
  type: depositTypeEnum.default("DEPOSIT"),
  amount: positiveAmountSchema,
  date: dateStringSchema,
  paymentMethod: paymentMethodEnum.default("CASH"),
  reference: z.string().trim().max(100).optional().or(z.literal("")),
  description: z.string().trim().max(300).optional().or(z.literal("")),
});

export const depositUpdateSchema = z.object({
  memberId: z.string().min(1).optional(),
  type: depositTypeEnum.optional(),
  amount: positiveAmountSchema.optional(),
  date: dateStringSchema.optional(),
  paymentMethod: paymentMethodEnum.optional(),
  reference: z.string().trim().max(100).nullable().optional().or(z.literal("")),
  description: z.string().trim().max(300).nullable().optional().or(z.literal("")),
});

export const fineCreateSchema = z.object({
  memberId: z.string().min(1, "Member is required"),
  amount: positiveAmountSchema,
  reason: z.string().trim().min(2, "Reason is required").max(300),
  date: dateStringSchema,
});

export const fineUpdateSchema = z.object({
  amount: positiveAmountSchema.optional(),
  reason: z.string().trim().min(2, "Reason is required").max(300).optional(),
  date: dateStringSchema.optional(),
});

export const finePaymentCreateSchema = z.object({
  amount: positiveAmountSchema,
  date: dateStringSchema,
  paymentMethod: paymentMethodEnum.default("CASH"),
  note: z.string().trim().max(300).optional().or(z.literal("")),
});

export const otherTransactionCreateSchema = z.object({
  type: otherTransactionTypeEnum.default("EXPENSE"),
  title: z.string().trim().min(2, "Title is required").max(150),
  amount: positiveAmountSchema,
  date: dateStringSchema,
  category: expenseCategoryEnum.default("MISCELLANEOUS"),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  paidByMemberId: z.string().trim().optional().nullable().or(z.literal("")),
});

export const otherTransactionUpdateSchema = z.object({
  type: otherTransactionTypeEnum.optional(),
  title: z.string().trim().min(2, "Title is required").max(150).optional(),
  amount: positiveAmountSchema.optional(),
  date: dateStringSchema.optional(),
  category: expenseCategoryEnum.optional(),
  description: z.string().trim().max(500).nullable().optional().or(z.literal("")),
  paidByMemberId: z.string().trim().nullable().optional().or(z.literal("")),
});

export const messPeriodCreateSchema = z
  .object({
    name: z.string().trim().min(2, "Period name is required").max(100),
    startDate: dateStringSchema,
    endDate: dateStringSchema,
    isActive: z.boolean().default(false),
    notes: z.string().trim().max(300).optional().or(z.literal("")),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export const messPeriodUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  startDate: dateStringSchema.optional(),
  endDate: dateStringSchema.optional(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(300).nullable().optional().or(z.literal("")),
});
