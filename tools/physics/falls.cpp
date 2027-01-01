// What the game needs of Jolt Physics, and nothing else of it: ground that lies still, bodies that fall, and the joints between them.
// Everything goes through one list of numbers, `io`. The other side of it is src/render/jolt.ts. Built by build.sh.
#include <Jolt/Jolt.h>
#include <Jolt/Core/JobSystemSingleThreaded.h>
#include <Jolt/Core/TempAllocator.h>
#include <Jolt/Physics/Body/BodyCreationSettings.h>
#include <Jolt/Physics/Collision/CollisionDispatch.h>
#include <Jolt/Physics/Collision/Shape/BoxShape.h>
#include <Jolt/Physics/Collision/Shape/CapsuleShape.h>
#include <Jolt/Physics/Collision/Shape/ConvexHullShape.h>
#include <Jolt/Physics/Collision/Shape/MeshShape.h>
#include <Jolt/Physics/Collision/Shape/SphereShape.h>
#include <Jolt/Physics/Constraints/HingeConstraint.h>
#include <Jolt/Physics/Constraints/SwingTwistConstraint.h>
#include <Jolt/Physics/PhysicsSystem.h>
#include <cstdarg>

using namespace JPH;
#define OUT extern "C" __attribute__((used, visibility("default")))

namespace {
constexpr int SLOTS = 384, WORDS = 8192;
constexpr ObjectLayer STILL = 0, LOOSE = 1;
/** Loose things only meet the ground. Two bodies on one spot lie on top of each other in the picture, and nobody pays for a pile. */
struct Meets final : BroadPhaseLayerInterface, ObjectVsBroadPhaseLayerFilter, ObjectLayerPairFilter {
	uint GetNumBroadPhaseLayers() const override { return 2; }
	BroadPhaseLayer GetBroadPhaseLayer(ObjectLayer l) const override { return BroadPhaseLayer((uint8)l); }
	bool ShouldCollide(ObjectLayer a, BroadPhaseLayer b) const override { return a == LOOSE && b == BroadPhaseLayer(STILL); }
	bool ShouldCollide(ObjectLayer a, ObjectLayer b) const override { return a != b; }
} meets;

float io[WORDS];
PhysicsSystem *world;
TempAllocator *room;
JobSystem *work;
struct Slot {
	BodyID id;
	bool used = false, still = false;
} slots[SLOTS];
Array<Ref<TwoBodyConstraint>> joints;

int take(const BodyID &id, bool still) {
	if (id.IsInvalid()) return -1;
	for (int i = 0; i < SLOTS; i++)
		if (!slots[i].used) {
			slots[i] = { id, true, still };
			return i;
		}
	BodyInterface &b = world->GetBodyInterfaceNoLock();
	b.RemoveBody(id);
	b.DestroyBody(id);
	return -1;
}
bool there(int i) { return i >= 0 && i < SLOTS && slots[i].used; }
Vec3 v3(const float *p) { return Vec3(p[0], p[1], p[2]); }
Quat q4(const float *p) { return Quat(p[0], p[1], p[2], p[3]).Normalized(); }
} // namespace

OUT float *f_io() { return io; }
OUT int f_words() { return WORDS; }

/** Once. Only the shapes used here are made known to it, so that the rest of Jolt is left out of the file. */
OUT void f_open(float gravity) {
	CollisionDispatch::sInit();
	ConvexShape::sRegister();
	SphereShape::sRegister();
	BoxShape::sRegister();
	CapsuleShape::sRegister();
	ConvexHullShape::sRegister();
	MeshShape::sRegister();
	room = new TempAllocatorImplWithMallocFallback(512 * 1024);
	work = new JobSystemSingleThreaded(cMaxPhysicsJobs);
	world = new PhysicsSystem;
	world->Init(SLOTS, 0, 1024, 1024, meets, meets, meets);
	world->SetGravity(Vec3(0, gravity, 0));
	PhysicsSettings s = world->GetPhysicsSettings();
	s.mTimeBeforeSleep = 0.3f;
	s.mPointVelocitySleepThreshold = 0.06f;
	world->SetPhysicsSettings(s);
}

/** Ground out of `n` triangles, nine numbers each. */
OUT int f_ground(int n) {
	TriangleList t;
	t.reserve(n);
	for (int i = 0; i < n; i++) {
		const float *p = io + i * 9;
		t.push_back(Triangle(Float3(p[0], p[1], p[2]), Float3(p[3], p[4], p[5]), Float3(p[6], p[7], p[8])));
	}
	MeshShapeSettings m(t);
	m.SetEmbedded();
	ShapeSettings::ShapeResult r = m.Create();
	if (r.HasError()) return -1;
	BodyCreationSettings c(r.Get(), RVec3::sZero(), Quat::sIdentity(), EMotionType::Static, STILL);
	c.mFriction = 0.9f;
	return take(world->GetBodyInterfaceNoLock().CreateAndAddBody(c, EActivation::DontActivate), true);
}

/**
 * Something that falls. shape 0: a capsule along y (io: radius, half the length between the two ends); 1: a box (io: half its three sides);
 * 2: the hull round `n` points that follow at io + 22. Then from io + 4: place, turn (x y z w), speed, spin, mass, friction, bounce, how fast it
 * loses speed and spin by itself.
 */
OUT int f_body(int shape, int n) {
	ShapeSettings::ShapeResult r;
	if (shape == 0) {
		CapsuleShapeSettings s(max(io[1], 0.005f), io[0]);
		s.SetEmbedded();
		r = s.Create();
	} else if (shape == 1) {
		Vec3 h = Vec3::sMax(v3(io), Vec3::sReplicate(0.008f));
		BoxShapeSettings s(h, min(0.02f, h.ReduceMin() * 0.5f));
		s.SetEmbedded();
		r = s.Create();
	} else {
		Array<Vec3> p;
		p.reserve(n);
		for (int i = 0; i < n; i++) p.push_back(v3(io + 22 + i * 3));
		ConvexHullShapeSettings s(p, 0.008f);
		s.SetEmbedded();
		r = s.Create();
	}
	if (r.HasError()) return -1;
	BodyCreationSettings c(r.Get(), v3(io + 4), q4(io + 7), EMotionType::Dynamic, LOOSE);
	c.mLinearVelocity = v3(io + 11);
	c.mAngularVelocity = v3(io + 14);
	c.mOverrideMassProperties = EOverrideMassProperties::CalculateInertia;
	c.mMassPropertiesOverride.mMass = io[17];
	c.mInertiaMultiplier = shape == 2 ? 1.0f : 1.6f; // thin limbs on heavy bodies shake otherwise
	c.mFriction = io[18];
	c.mRestitution = io[19];
	c.mLinearDamping = io[20];
	c.mAngularDamping = io[21];
	c.mMotionQuality = EMotionQuality::LinearCast; // a sherd is thinner than what it flies in one step
	c.mMaxAngularVelocity = 30.0f;
	return take(world->GetBodyInterfaceNoLock().CreateAndAddBody(c, EActivation::Activate), false);
}

/**
 * Holds b to a. io: where, along what and across what, first as a knows it, then as b does (18 numbers); then the limits. kind 0, a ball:
 * how far it may lean from the line, along `across` and away from it, and turn about it from and to. kind 1, a hinge about the line: from and to.
 * The last number is how stiff it is.
 */
OUT int f_joint(int kind, int a, int b) {
	if (!there(a) || !there(b)) return 0;
	BodyLockInterfaceNoLock const &l = world->GetBodyLockInterfaceNoLock();
	BodyLockWrite la(l, slots[a].id), lb(l, slots[b].id);
	if (!la.Succeeded() || !lb.Succeeded()) return 0;
	const float *p = io;
	Ref<TwoBodyConstraint> j;
	if (kind == 0) {
		SwingTwistConstraintSettings s;
		s.SetEmbedded();
		s.mSpace = EConstraintSpace::LocalToBodyCOM;
		s.mPosition1 = v3(p), s.mTwistAxis1 = v3(p + 3), s.mPlaneAxis1 = v3(p + 6);
		s.mPosition2 = v3(p + 9), s.mTwistAxis2 = v3(p + 12), s.mPlaneAxis2 = v3(p + 15);
		s.mNormalHalfConeAngle = p[18], s.mPlaneHalfConeAngle = p[19], s.mTwistMinAngle = p[20], s.mTwistMaxAngle = p[21];
		s.mMaxFrictionTorque = p[22];
		j = s.Create(la.GetBody(), lb.GetBody());
	} else {
		HingeConstraintSettings s;
		s.SetEmbedded();
		s.mSpace = EConstraintSpace::LocalToBodyCOM;
		s.mPoint1 = v3(p), s.mHingeAxis1 = v3(p + 3), s.mNormalAxis1 = v3(p + 6);
		s.mPoint2 = v3(p + 9), s.mHingeAxis2 = v3(p + 12), s.mNormalAxis2 = v3(p + 15);
		s.mLimitsMin = p[18], s.mLimitsMax = p[19];
		s.mMaxFrictionTorque = p[22];
		j = s.Create(la.GetBody(), lb.GetBody());
	}
	world->AddConstraint(j);
	joints.push_back(j);
	return 1;
}

/** Gone, with its joints. */
OUT void f_drop(int i) {
	if (!there(i)) return;
	BodyInterface &b = world->GetBodyInterfaceNoLock();
	for (size_t k = joints.size(); k-- > 0;) {
		TwoBodyConstraint *j = joints[k];
		if (j->GetBody1()->GetID() == slots[i].id || j->GetBody2()->GetID() == slots[i].id) {
			world->RemoveConstraint(j);
			joints[k] = joints.back();
			joints.pop_back();
		}
	}
	b.RemoveBody(slots[i].id);
	b.DestroyBody(slots[i].id);
	slots[i].used = false;
}

/** One step. How many are still moving; where everything loose is now lies at io + 8 * its number: awake or not, place, turn. */
OUT int f_step(float dt) {
	world->Update(dt, 1, room, work);
	BodyInterface &b = world->GetBodyInterfaceNoLock();
	int n = 0;
	for (int i = 0; i < SLOTS; i++) {
		if (!slots[i].used || slots[i].still) continue;
		float *p = io + i * 8;
		const bool up = b.IsActive(slots[i].id);
		n += up;
		p[0] = up;
		RVec3 x;
		Quat q;
		b.GetPositionAndRotation(slots[i].id, x, q);
		p[1] = x.GetX(), p[2] = x.GetY(), p[3] = x.GetZ();
		p[4] = q.GetX(), p[5] = q.GetY(), p[6] = q.GetZ(), p[7] = q.GetW();
	}
	return n;
}
