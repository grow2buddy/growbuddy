package com.growbuddy.tv;

import android.app.job.JobParameters;
import android.app.job.JobService;

/**
 * 持久定时任务：每 15 分钟喊一次守护服务。
 *
 * 用 JobScheduler 而不是普通定时器的原因：setPersisted(true) 的任务在开机后由系统
 * 自己重新排程，哪怕这次开机广播被厂商拦了、应用也没被打开，这条任务仍会到点触发。
 */
public class TvGuardJobService extends JobService {

    @Override
    public boolean onStartJob(JobParameters params) {
        TvGuardService.ensure(this, "job");
        return false;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}
