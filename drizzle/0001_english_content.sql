ALTER TABLE "activities" ADD COLUMN "title_en" text;--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN "address_en" text;--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN "description_en" text;--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN "organizer_name_en" text;--> statement-breakpoint
ALTER TABLE "banners" ADD COLUMN "title_en" text;--> statement-breakpoint
ALTER TABLE "banners" ADD COLUMN "image_url_en" text;--> statement-breakpoint
ALTER TABLE "budget_claims" ADD COLUMN "activity_title_en" text;--> statement-breakpoint
ALTER TABLE "budget_claims" ADD COLUMN "cost_detail_en" text;--> statement-breakpoint
ALTER TABLE "clubs" ADD COLUMN "name_en" text;--> statement-breakpoint
ALTER TABLE "clubs" ADD COLUMN "description_en" text;--> statement-breakpoint
ALTER TABLE "clubs" ADD COLUMN "leader_name_en" text;--> statement-breakpoint
ALTER TABLE "clubs" ADD COLUMN "co_leader_names_en" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "name_en" text;