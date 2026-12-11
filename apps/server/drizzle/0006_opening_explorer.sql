CREATE TABLE "opening_game" (
	"game_id" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "opening_move" (
	"position" text NOT NULL,
	"uci" text NOT NULL,
	"san" text NOT NULL,
	"white" integer DEFAULT 0 NOT NULL,
	"draws" integer DEFAULT 0 NOT NULL,
	"black" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "opening_move_position_uci_pk" PRIMARY KEY("position","uci")
);
--> statement-breakpoint
ALTER TABLE "opening_game" ADD CONSTRAINT "opening_game_game_id_game_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."game"("id") ON DELETE cascade ON UPDATE no action;