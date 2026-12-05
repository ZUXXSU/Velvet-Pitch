-- CreateTable
CREATE TABLE "social_posts" (
    "id" UUID NOT NULL,
    "author_type" TEXT NOT NULL,
    "page_id" UUID,
    "creator_id" UUID,
    "author_user_id" UUID NOT NULL,
    "text" TEXT NOT NULL DEFAULT '',
    "media" JSONB NOT NULL DEFAULT '[]',
    "campaign_id" UUID,
    "mentions" JSONB NOT NULL DEFAULT '[]',
    "reactions_count" INTEGER NOT NULL DEFAULT 0,
    "reaction_counts" JSONB NOT NULL DEFAULT '{}',
    "comments_count" INTEGER NOT NULL DEFAULT 0,
    "shares_count" INTEGER NOT NULL DEFAULT 0,
    "is_test" BOOLEAN NOT NULL DEFAULT false,
    "hidden_at" TIMESTAMP(3),
    "edited_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "social_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_post_reactions" (
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_post_reactions_pkey" PRIMARY KEY ("post_id","user_id")
);

-- CreateTable
CREATE TABLE "social_comments" (
    "id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "parent_id" UUID,
    "author_user_id" UUID NOT NULL,
    "author_type" TEXT NOT NULL,
    "page_id" UUID,
    "creator_id" UUID,
    "text" TEXT NOT NULL,
    "mentions" JSONB NOT NULL DEFAULT '[]',
    "replies_count" INTEGER NOT NULL DEFAULT 0,
    "hidden_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "social_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "social_posts_page_id_id_idx" ON "social_posts"("page_id", "id");

-- CreateIndex
CREATE INDEX "social_posts_creator_id_id_idx" ON "social_posts"("creator_id", "id");

-- CreateIndex
CREATE INDEX "social_posts_deleted_at_hidden_at_id_idx" ON "social_posts"("deleted_at", "hidden_at", "id");

-- CreateIndex
CREATE INDEX "social_post_reactions_user_id_idx" ON "social_post_reactions"("user_id");

-- CreateIndex
CREATE INDEX "social_comments_post_id_parent_id_id_idx" ON "social_comments"("post_id", "parent_id", "id");

-- AddForeignKey
ALTER TABLE "social_post_reactions" ADD CONSTRAINT "social_post_reactions_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "social_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_comments" ADD CONSTRAINT "social_comments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "social_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
