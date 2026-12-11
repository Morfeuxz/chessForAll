ALTER TABLE "game" ADD COLUMN "white_ms" integer;--> statement-breakpoint
ALTER TABLE "game" ADD COLUMN "black_ms" integer;--> statement-breakpoint
ALTER TABLE "game" ADD COLUMN "last_move_at" timestamp with time zone;