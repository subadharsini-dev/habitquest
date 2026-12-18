import { prisma } from "../lib/prisma.js";

function orderedPair(id1: string, id2: string): [string, string] {
  return id1 < id2 ? [id1, id2] : [id2, id1];
}

export async function searchUsers(currentUserId: string, query: string) {
  const q = query.trim();
  if (!q) return [];

  const users = await prisma.user.findMany({
    where: {
      id: { not: currentUserId },
      OR: [
        { username: { contains: q, mode: "insensitive" } },
        { friendCode: { equals: q.toUpperCase() } },
        { profile: { displayName: { contains: q, mode: "insensitive" } } },
      ],
    },
    take: 20,
    select: {
      id: true,
      username: true,
      friendCode: true,
      profile: {
        select: { displayName: true, avatarUrl: true, level: true },
      },
    },
  });

  // Filter out blocked users and attach relationship status
  const friendships = await prisma.friendship.findMany({
    where: {
      OR: [{ userAId: currentUserId }, { userBId: currentUserId }],
    },
  });
  const pendingReqs = await prisma.friendRequest.findMany({
    where: {
      status: "PENDING",
      OR: [{ senderId: currentUserId }, { receiverId: currentUserId }],
    },
  });

  return users
    .map((u) => {
      const [a, b] = orderedPair(currentUserId, u.id);
      const fs = friendships.find((f) => f.userAId === a && f.userBId === b);
      if (fs?.status === "BLOCKED") return null;
      const req = pendingReqs.find(
        (r) =>
          (r.senderId === currentUserId && r.receiverId === u.id) ||
          (r.senderId === u.id && r.receiverId === currentUserId)
      );
      return {
        id: u.id,
        username: u.username,
        friendCode: u.friendCode,
        displayName: u.profile?.displayName ?? u.username,
        avatarUrl: u.profile?.avatarUrl ?? null,
        level: u.profile?.level ?? 1,
        relationship:
          fs?.status === "ACTIVE"
            ? "FRIEND"
            : req
              ? req.senderId === currentUserId
                ? "REQUEST_SENT"
                : "REQUEST_RECEIVED"
              : "NONE",
      };
    })
    .filter(Boolean);
}

export async function sendFriendRequest(senderId: string, receiverId: string) {
  if (senderId === receiverId) {
    throw new Error("You cannot send a friend request to yourself");
  }

  const receiver = await prisma.user.findUnique({ where: { id: receiverId } });
  if (!receiver) throw new Error("User not found");

  const [userAId, userBId] = orderedPair(senderId, receiverId);
  const existingFs = await prisma.friendship.findUnique({
    where: { userAId_userBId: { userAId, userBId } },
  });
  if (existingFs?.status === "BLOCKED") {
    throw new Error("Cannot send request to this user");
  }
  if (existingFs?.status === "ACTIVE") {
    throw new Error("You are already friends");
  }

  // Check if reverse request exists -> auto accept!
  const reverse = await prisma.friendRequest.findUnique({
    where: { senderId_receiverId: { senderId: receiverId, receiverId: senderId } },
  });
  if (reverse && reverse.status === "PENDING") {
    return respondToFriendRequest(senderId, reverse.id, "ACCEPT");
  }

  const req = await prisma.friendRequest.upsert({
    where: { senderId_receiverId: { senderId, receiverId } },
    update: { status: "PENDING" },
    create: { senderId, receiverId, status: "PENDING" },
    include: {
      sender: { include: { profile: true } },
    },
  });

  await prisma.notification.create({
    data: {
      userId: receiverId,
      type: "FRIEND_REQUEST",
      title: "New Friend Request",
      body: `${req.sender.profile?.displayName ?? req.sender.username} (@${req.sender.username}) wants to connect on HabitQuest.`,
      actionUrl: "/friends",
    },
  });

  return req;
}

export async function respondToFriendRequest(
  userId: string,
  requestId: string,
  action: "ACCEPT" | "REJECT"
) {
  return prisma.$transaction(async (tx) => {
    const req = await tx.friendRequest.findUnique({ where: { id: requestId } });
    if (!req || req.receiverId !== userId) {
      throw new Error("Friend request not found");
    }
    if (req.status !== "PENDING") {
      throw new Error("Friend request already processed");
    }

    if (action === "REJECT") {
      return tx.friendRequest.update({
        where: { id: requestId },
        data: { status: "REJECTED" },
      });
    }

    const updated = await tx.friendRequest.update({
      where: { id: requestId },
      data: { status: "ACCEPTED" },
    });

    const [userAId, userBId] = orderedPair(req.senderId, req.receiverId);
    await tx.friendship.upsert({
      where: { userAId_userBId: { userAId, userBId } },
      update: { status: "ACTIVE", blockedById: null },
      create: { userAId, userBId, status: "ACTIVE" },
    });

    return updated;
  });
}

export async function listFriendsAndRequests(userId: string) {
  const [friendships, incoming, outgoing] = await Promise.all([
    prisma.friendship.findMany({
      where: {
        status: "ACTIVE",
        OR: [{ userAId: userId }, { userBId: userId }],
      },
      include: {
        userA: {
          select: {
            id: true,
            username: true,
            friendCode: true,
            profile: { select: { displayName: true, avatarUrl: true, level: true } },
          },
        },
        userB: {
          select: {
            id: true,
            username: true,
            friendCode: true,
            profile: { select: { displayName: true, avatarUrl: true, level: true } },
          },
        },
      },
    }),
    prisma.friendRequest.findMany({
      where: { receiverId: userId, status: "PENDING" },
      include: {
        sender: {
          select: {
            id: true,
            username: true,
            friendCode: true,
            profile: { select: { displayName: true, avatarUrl: true, level: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.friendRequest.findMany({
      where: { senderId: userId, status: "PENDING" },
      include: {
        receiver: {
          select: {
            id: true,
            username: true,
            friendCode: true,
            profile: { select: { displayName: true, avatarUrl: true, level: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const friends = await Promise.all(
    friendships.map(async (f) => {
      const friend = f.userAId === userId ? f.userB : f.userA;
      const activeDuoCount = await prisma.duoChallenge.count({
        where: {
          status: "ACTIVE",
          AND: [
            { participants: { some: { userId, inviteStatus: "ACCEPTED" } } },
            { participants: { some: { userId: friend.id, inviteStatus: "ACCEPTED" } } },
          ],
        },
      });
      return {
        friendshipId: f.id,
        id: friend.id,
        username: friend.username,
        friendCode: friend.friendCode,
        displayName: friend.profile?.displayName ?? friend.username,
        avatarUrl: friend.profile?.avatarUrl ?? null,
        level: friend.profile?.level ?? 1,
        activeDuoCount,
      };
    })
  );

  return { friends, incoming, outgoing };
}

export async function removeFriend(userId: string, friendId: string) {
  const [userAId, userBId] = orderedPair(userId, friendId);
  await prisma.friendship.deleteMany({
    where: { userAId, userBId },
  });
  await prisma.friendRequest.deleteMany({
    where: {
      OR: [
        { senderId: userId, receiverId: friendId },
        { senderId: friendId, receiverId: userId },
      ],
    },
  });
}

export async function blockUser(userId: string, targetUserId: string) {
  if (userId === targetUserId) throw new Error("Cannot block yourself");
  const [userAId, userBId] = orderedPair(userId, targetUserId);
  await prisma.friendRequest.updateMany({
    where: {
      status: "PENDING",
      OR: [
        { senderId: userId, receiverId: targetUserId },
        { senderId: targetUserId, receiverId: userId },
      ],
    },
    data: { status: "CANCELLED" },
  });

  return prisma.friendship.upsert({
    where: { userAId_userBId: { userAId, userBId } },
    update: { status: "BLOCKED", blockedById: userId },
    create: { userAId, userBId, status: "BLOCKED", blockedById: userId },
  });
}
