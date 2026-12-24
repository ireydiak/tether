# Tether (working name)

A command-line tool for running and testing a team's AWS application on a developer's machine, as close to production as practical.

## Language

**Local Mode**:
Running the application with every AWS resource emulated on the developer's machine. It is the default.
_Avoid_: Offline mode, sandbox

**Live Mode**:
Running the application's compute and queues on the developer's machine against the **Data Stores** of a **Cloud Profile**.
_Avoid_: Remote mode, prod mode

**Cloud Profile**:
The named AWS environment, such as production or staging, that **Live Mode** targets or that data is copied from.
_Avoid_: Stage, environment

**Write Access**:
An explicit opt-in that lets **Live Mode** create and update data in **Data Stores**. It never permits changing infrastructure, and permits deleting data only inside a DynamoDB batch write.
_Avoid_: Read-write mode, admin mode

**Data Store**:
A resource that holds application data, such as a database or a bucket. A queue is not one.
_Avoid_: Data source, storage

**Seed**:
An optional copy of data or parameters from a **Cloud Profile** into the local resources used by **Local Mode**.
_Avoid_: Sync, mirror, import

**Workflow**:
A developer-defined, named set of scripts that the tool runs against an environment.
_Avoid_: Task, pipeline, hook

**Known Gap**:
A production behaviour that **Local Mode** does not reproduce, documented so it can be checked when deploying.
_Avoid_: Limitation, unsupported feature
