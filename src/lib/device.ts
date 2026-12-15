import type { AppError } from "../domain/core/errors";
import type { Result } from "../domain/core/result";
import type { GpuInfo, HardwareInfo, LocalSoftware } from "../domain/device";
import { callCommand } from "./ipc";

export async function getDeviceInfo(): Promise<
  Result<[HardwareInfo, GpuInfo[]], AppError>
> {
  return callCommand<[HardwareInfo, GpuInfo[]]>("get_device_info");
}

export async function getLocalSoftware(): Promise<
  Result<LocalSoftware, AppError>
> {
  return callCommand<LocalSoftware>("get_local_software");
}
