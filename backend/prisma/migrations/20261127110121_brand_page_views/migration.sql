-- CreateTable
CREATE TABLE "brand_page_views_daily" (
    "page_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "brand_page_views_daily_pkey" PRIMARY KEY ("page_id","date")
);

-- AddForeignKey
ALTER TABLE "brand_page_views_daily" ADD CONSTRAINT "brand_page_views_daily_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "brand_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
