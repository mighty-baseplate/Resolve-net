import { and, desc, eq, sql } from "drizzle-orm";
import { issues, users, votes, type InsertIssue, type Issue, type IssueStatus, type User } from "@shared/schema";
import { db } from "./db";

const UNIQUE_VIOLATION = "23505";

function issueColumns(userId: number) {
  return {
    id: issues.id,
    title: issues.title,
    description: issues.description,
    location: issues.location,
    address: issues.address,
    imageUrl: issues.imageUrl,
    status: issues.status,
    votes: issues.votes,
    userId: issues.userId,
    createdAt: issues.createdAt,
    hasVoted: sql<boolean>`exists (select 1 from ${votes} where ${votes.issueId} = ${issues.id} and ${votes.userId} = ${userId})`,
  };
}

export const storage = {
  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  },

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  },

  // Returns undefined when the username is taken.
  async createUser(user: Pick<User, "username" | "password" | "role">): Promise<User | undefined> {
    try {
      const [created] = await db.insert(users).values(user).returning();
      return created;
    } catch (err: any) {
      if ((err.code ?? err.cause?.code) === UNIQUE_VIOLATION) return undefined;
      throw err;
    }
  },

  async getIssues(userId: number): Promise<Issue[]> {
    return db.select(issueColumns(userId)).from(issues).orderBy(desc(issues.createdAt));
  },

  async getIssue(id: number, userId: number): Promise<Issue | undefined> {
    const [issue] = await db.select(issueColumns(userId)).from(issues).where(eq(issues.id, id));
    return issue;
  },

  async createIssue(issue: InsertIssue, userId: number): Promise<Issue> {
    const [created] = await db.insert(issues).values({ ...issue, userId }).returning();
    return { ...created, hasVoted: false };
  },

  async updateIssueStatus(id: number, status: IssueStatus, userId: number): Promise<Issue | undefined> {
    await db.update(issues).set({ status }).where(eq(issues.id, id));
    return this.getIssue(id, userId);
  },

  // Voting twice, or taking back a vote that was never cast, changes nothing.
  async setVote(id: number, userId: number, voted: boolean): Promise<Issue | undefined> {
    if (!(await this.getIssue(id, userId))) return undefined;

    await db.transaction(async (tx) => {
      const changed = voted
        ? await tx.insert(votes).values({ issueId: id, userId }).onConflictDoNothing().returning()
        : await tx.delete(votes).where(and(eq(votes.issueId, id), eq(votes.userId, userId))).returning();
      if (changed.length === 0) return;
      await tx
        .update(issues)
        .set({ votes: sql`${issues.votes} + ${voted ? 1 : -1}` })
        .where(eq(issues.id, id));
    });
    return this.getIssue(id, userId);
  },
};
