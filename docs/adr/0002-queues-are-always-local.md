# Queues are always local, even in Live Mode

In Live Mode the Data Stores are real but every queue is emulated: messages are sent to and consumed from local queues only. Consuming a real queue deletes messages and takes work from the deployed application, and sending to one makes deployed code run rather than the developer's.
