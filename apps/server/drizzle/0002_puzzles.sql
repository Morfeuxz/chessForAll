CREATE TABLE "puzzle_attempt" (
	"user_id" text NOT NULL,
	"puzzle_id" text NOT NULL,
	"solved" boolean NOT NULL,
	"rating_diff" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "puzzle_attempt_user_id_puzzle_id_pk" PRIMARY KEY("user_id","puzzle_id")
);
--> statement-breakpoint
CREATE TABLE "puzzle_rating" (
	"user_id" text PRIMARY KEY NOT NULL,
	"rating" real DEFAULT 1500 NOT NULL,
	"deviation" real DEFAULT 350 NOT NULL,
	"volatility" real DEFAULT 0.06 NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "puzzle" (
	"id" text PRIMARY KEY NOT NULL,
	"fen" text NOT NULL,
	"moves" text[] NOT NULL,
	"rating" integer NOT NULL,
	"rating_deviation" integer NOT NULL,
	"rating_bucket" integer NOT NULL,
	"popularity" integer DEFAULT 0 NOT NULL,
	"plays" integer DEFAULT 0 NOT NULL,
	"themes" text[] DEFAULT '{}' NOT NULL,
	"game_url" text,
	"opening_tags" text[] DEFAULT '{}' NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "puzzle_attempt" ADD CONSTRAINT "puzzle_attempt_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "puzzle_attempt" ADD CONSTRAINT "puzzle_attempt_puzzle_id_puzzle_id_fk" FOREIGN KEY ("puzzle_id") REFERENCES "public"."puzzle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "puzzle_rating" ADD CONSTRAINT "puzzle_rating_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "puzzle_attempt_user_created_idx" ON "puzzle_attempt" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "puzzle_bucket_id_idx" ON "puzzle" USING btree ("rating_bucket","id");