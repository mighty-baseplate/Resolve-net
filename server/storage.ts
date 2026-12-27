import { desc, eq } from "drizzle-orm";
import { issues, users, type InsertIssue, type Issue, type IssueStatus, type User } from "@shared/schema";
import { db } from "./db";

const UNIQUE_VIOLATION = "23505";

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

  async getIssues(): Promise<Issue[]> {
    return db.select().from(issues).orderBy(desc(issues.createdAt));
  },

  async createIssue(issue: InsertIssue, userId: number): Promise<Issue> {
    const [created] = await db.insert(issues).values({ ...issue, userId }).returning();
    return created;
  },

  async updateIssueStatus(id: number, status: IssueStatus): Promise<Issue | undefined> {
    const [issue] = await db.update(issues).set({ status }).where(eq(issues.id, id)).returning();
    return issue;
  },

  async updateIssueVotes(id: number, increment: boolean): Promise<Issue | undefined> {
    const [issue] = await db.select().from(issues).where(eq(issues.id, id));
    if (!issue) return undefined;

    const [updated] = await db
      .update(issues)
      .set({ votes: increment ? issue.votes + 1 : issue.votes - 1 })
      .where(eq(issues.id, id))
      .returning();
    return updated;
  },
};
