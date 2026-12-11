CREATE TABLE "class_review" (
	"class_id" text NOT NULL,
	"user_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"rating" integer NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "class_review_class_id_user_id_pk" PRIMARY KEY("class_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "class_signup" (
	"class_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "class_signup_class_id_user_id_pk" PRIMARY KEY("class_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "class" ADD COLUMN "starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "class" ADD COLUMN "duration_minutes" integer;--> statement-breakpoint
ALTER TABLE "class" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "class_review" ADD CONSTRAINT "class_review_class_id_class_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."class"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_review" ADD CONSTRAINT "class_review_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_review" ADD CONSTRAINT "class_review_teacher_id_user_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_signup" ADD CONSTRAINT "class_signup_class_id_class_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."class"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_signup" ADD CONSTRAINT "class_signup_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "class_review_teacher_idx" ON "class_review" USING btree ("teacher_id","created_at");